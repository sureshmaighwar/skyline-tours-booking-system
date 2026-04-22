"""
Import historical Booking.com reservations from ``.xls`` / ``.xlsx`` exports.

Maps columns heuristically and reuses ``ota_booking_com.upsert_reservation_from_record``.
Ensure **Platform** ``Booking.com`` exists, **Ota room mappings** (or room numbers in room titles),
and **BOOKING_COM_FALLBACK_ROOM_NUMBER** in ``.env`` if mapping fails.

Examples::

    python manage.py import_booking_com_xls --analyze Docs/Old_Reservations/export.xls
    python manage.py import_booking_com_xls --dry-run path/to/a.xls path/to/b.xls
    python manage.py import_booking_com_xls path/to/a.xls path/to/b.xls
    python manage.py import_booking_com_xls --skip-existing path/to/a.xls   # insert-only (skip duplicate OTA ids)
    python manage.py import_booking_com_xls --force path/to/a.xls           # upsert when OTA id exists (default)
    python manage.py import_booking_com_xls --no-create-users --no-create-transactions path/to/a.xls
    python manage.py import_booking_com_xls path/to/a.xls --output-report import_report.json --verbose
"""
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.bookings.booking_xls_import import sheet_to_records, summarize_headers
from apps.bookings.ota_booking_com import (
    build_ota_bulk_import_context,
    get_or_create_booking_platform,
    upsert_reservation_from_record,
)


def _clean_path_arg(raw: str) -> str:
    """Strip wrapping quotes and accidental line breaks from pasted PowerShell paths."""
    s = (raw or "").strip().strip('"').strip("'")
    s = s.replace("\r\n", " ").replace("\n", " ").replace("\r", " ")
    return " ".join(s.split()) if s else s


def _resolve_import_path(raw: str) -> Path:
    """
    Resolve a user-supplied path: CWD-relative, then ``Room-Booking/Docs/Old_Reservations/<name>``.
    ``ROOT_DIR`` in settings is ``skyline_booking/``; its parent is the repo root ``Room-Booking/``.
    """
    s = _clean_path_arg(raw)
    if not s:
        raise CommandError("Empty path.")
    repo_root = Path(settings.ROOT_DIR).resolve().parent

    p = Path(s).expanduser()
    if not p.is_absolute():
        p = (Path.cwd() / p).resolve()
    else:
        p = p.resolve()

    if p.is_file():
        return p

    name = p.name
    alt = repo_root / "Docs" / "Old_Reservations" / name
    if name and alt.is_file():
        return alt

    raise CommandError(
        "File not found.\n"
        f"  Resolved: {p}\n"
        f"  Fallback: {alt} ({'exists' if alt.is_file() else 'missing'})\n"
        f"  Current directory: {Path.cwd()}\n"
        "  Copy your Booking.com .xls into:\n"
        f"    {repo_root / 'Docs' / 'Old_Reservations'}\n"
        "  Then run again with one line (no line break in the path), e.g.:\n"
        f'    python manage.py import_booking_com_xls --analyze "{alt}"\n'
        "  Or from backend folder:\n"
        f'    python manage.py import_booking_com_xls --analyze "..\\\\..\\\\Docs\\\\Old_Reservations\\\\{name}"\n'
    )


class Command(BaseCommand):
    help = "Import Booking.com spreadsheet exports (.xls/.xlsx) into reservations."

    def add_arguments(self, parser):
        parser.add_argument(
            "paths",
            nargs="+",
            type=str,
            help="One or more .xls or .xlsx files",
        )
        parser.add_argument(
            "--analyze",
            action="store_true",
            help="Print detected columns and row counts only (no import).",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Parse rows and show what would be imported; no database writes.",
        )
        cu = parser.add_mutually_exclusive_group()
        cu.add_argument(
            "--create-users",
            dest="create_users",
            action="store_true",
            help="Create/link a Customer user per reservation (default: on).",
        )
        cu.add_argument(
            "--no-create-users",
            dest="create_users",
            action="store_false",
            help="Do not create guest users (reservations may have no User_ID).",
        )
        ct = parser.add_mutually_exclusive_group()
        ct.add_argument(
            "--create-transactions",
            dest="create_transactions",
            action="store_true",
            help="Create a transactions_log row for each non-canceled reservation if missing (default: on).",
        )
        ct.add_argument(
            "--no-create-transactions",
            dest="create_transactions",
            action="store_false",
            help="Do not create payment rows in transactions_log.",
        )
        ff = parser.add_mutually_exclusive_group()
        ff.add_argument(
            "--force",
            dest="force",
            action="store_true",
            help="Upsert: update when the Booking.com id already exists (default when neither flag is set).",
        )
        ff.add_argument(
            "--skip-existing",
            dest="skip_existing",
            action="store_true",
            help="Insert-only: skip rows whose Booking.com id is already imported (no update).",
        )
        parser.add_argument(
            "--output-report",
            type=str,
            default="",
            metavar="PATH",
            help="Write a JSON summary (counts, errors) to this path after import.",
        )
        parser.add_argument(
            "--verbose",
            action="store_true",
            help="Log each successfully imported row (row number and Booking.com id).",
        )
        parser.set_defaults(
            create_users=True,
            create_transactions=True,
            force=False,
            skip_existing=False,
        )

    def handle(self, *args, **options):
        paths = [_resolve_import_path(p) for p in options["paths"]]
        analyze = options["analyze"]
        dry = options["dry_run"]
        create_users = options["create_users"]
        create_transactions = options["create_transactions"]
        skip_if_exists = bool(options["skip_existing"]) and not bool(options["force"])
        output_report = (options.get("output_report") or "").strip()
        verbose = bool(options.get("verbose"))

        if analyze:
            for path in paths:
                self.stdout.write(summarize_headers(path))
                self.stdout.write("")
            return

        self.stdout.write(
            self.style.NOTICE(
                f"Options: create_users={create_users} create_transactions={create_transactions} "
                f"skip_if_exists={skip_if_exists} (use --skip-existing to skip duplicates; "
                f"--force overrides skip-existing)"
            )
        )
        platform = get_or_create_booking_platform()
        bulk_ctx = build_ota_bulk_import_context(platform)
        total_created = total_updated = total_errors = total_skipped = 0
        err_msgs: list[str] = []
        ok_lines: list[str] = []
        stats = {
            "users_created": 0,
            "password_reset_required": 0,
            "transactions_created": 0,
            "transactions_synced": 0,
            "transactions_deleted": 0,
        }

        for path in paths:
            self.stdout.write(self.style.NOTICE(f"--- {path.name} ---"))
            records, warnings = sheet_to_records(path)
            for w in warnings[:30]:
                self.stdout.write(self.style.WARNING(w))
            if len(warnings) > 30:
                self.stdout.write(self.style.WARNING(f"... and {len(warnings) - 30} more warnings"))

            for row_num, rec in enumerate(records, start=1):
                rec["ota_import_file"] = path.name
                rec["ota_import_source"] = "booking.com_xls"
                if dry:
                    self.stdout.write(
                        f"  [dry-run] row {row_num} {rec.get('reservation_id')} "
                        f"{rec.get('checkin')}→{rec.get('checkout')} room={rec.get('room_name')!r}"
                    )
                    continue
                try:
                    obj, was_created = upsert_reservation_from_record(
                        rec,
                        platform=platform,
                        bulk=bulk_ctx,
                        create_user=create_users,
                        create_transaction_log=create_transactions,
                        skip_if_exists=skip_if_exists,
                        stats=stats,
                    )
                    if was_created:
                        total_created += 1
                    else:
                        if skip_if_exists:
                            total_skipped += 1
                        else:
                            total_updated += 1
                    if verbose:
                        rid = rec.get("reservation_id", "?")
                        line = f"{path.name} row {row_num} #{rid} reservation_id={obj.id} created={was_created}"
                        ok_lines.append(line)
                        self.stdout.write(self.style.SUCCESS(f"  OK {line}"))
                except Exception as exc:
                    total_errors += 1
                    rid = rec.get("reservation_id", "?")
                    msg = f"{path.name} row {row_num} #{rid}: {exc}"
                    err_msgs.append(msg)
                    self.stdout.write(self.style.ERROR(f"  ERROR {msg}"))

        if dry:
            self.stdout.write(self.style.SUCCESS("Dry-run finished. Parsed rows shown above."))
            return

        self.stdout.write(
            self.style.SUCCESS(
                f"Done. created={total_created} updated={total_updated} skipped={total_skipped} "
                f"errors={total_errors} users_created={stats['users_created']} "
                f"password_reset_required={stats.get('password_reset_required', 0)} "
                f"transactions_created={stats['transactions_created']} "
                f"transactions_synced={stats.get('transactions_synced', 0)} "
                f"transactions_deleted={stats.get('transactions_deleted', 0)}"
            )
        )
        for m in err_msgs[:80]:
            self.stdout.write(self.style.WARNING(m))
        if len(err_msgs) > 80:
            self.stdout.write(self.style.WARNING(f"... {len(err_msgs) - 80} more errors"))

        if output_report:
            report_path = Path(output_report).expanduser()
            if not report_path.is_absolute():
                report_path = Path.cwd() / report_path
            payload = {
                "generated_at": datetime.now().isoformat(timespec="seconds"),
                "paths": [str(p) for p in paths],
                "create_users": create_users,
                "create_transactions": create_transactions,
                "skip_if_exists": skip_if_exists,
                "created": total_created,
                "updated": total_updated,
                "skipped": total_skipped,
                "errors": total_errors,
                "users_created": stats["users_created"],
                "password_reset_required": stats.get("password_reset_required", 0),
                "transactions_created": stats["transactions_created"],
                "transactions_synced": stats.get("transactions_synced", 0),
                "transactions_deleted": stats.get("transactions_deleted", 0),
                "error_messages": err_msgs,
                "ok_lines": ok_lines if verbose else [],
            }
            report_path.parent.mkdir(parents=True, exist_ok=True)
            report_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
            self.stdout.write(self.style.NOTICE(f"Report written to {report_path}"))
