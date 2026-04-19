"""
Import historical Booking.com reservations from ``.xls`` / ``.xlsx`` exports.

Maps columns heuristically and reuses ``ota_booking_com.upsert_reservation_from_record``.
Ensure **Platform** ``Booking.com`` exists, **Ota room mappings** (or room numbers in room titles),
and **BOOKING_COM_FALLBACK_ROOM_NUMBER** in ``.env`` if mapping fails.

Examples::

    python manage.py import_booking_com_xls --analyze Docs/Old_Reservations/export.xls
    python manage.py import_booking_com_xls --dry-run path/to/a.xls path/to/b.xls
    python manage.py import_booking_com_xls path/to/a.xls path/to/b.xls
"""
from __future__ import annotations

from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.bookings.booking_xls_import import sheet_to_records, summarize_headers
from apps.bookings.ota_booking_com import get_or_create_booking_platform, upsert_reservation_from_record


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

    def handle(self, *args, **options):
        paths = [_resolve_import_path(p) for p in options["paths"]]
        analyze = options["analyze"]
        dry = options["dry_run"]

        if analyze:
            for path in paths:
                self.stdout.write(summarize_headers(path))
                self.stdout.write("")
            return

        platform = get_or_create_booking_platform()
        total_created = total_updated = total_errors = 0
        err_msgs: list[str] = []

        for path in paths:
            self.stdout.write(self.style.NOTICE(f"--- {path.name} ---"))
            records, warnings = sheet_to_records(path)
            for w in warnings[:30]:
                self.stdout.write(self.style.WARNING(w))
            if len(warnings) > 30:
                self.stdout.write(self.style.WARNING(f"... and {len(warnings) - 30} more warnings"))

            for rec in records:
                rec["ota_import_file"] = path.name
                rec["ota_import_source"] = "booking.com_xls"
                if dry:
                    self.stdout.write(f"  [dry-run] {rec.get('reservation_id')} {rec.get('checkin')}→{rec.get('checkout')} room={rec.get('room_name')!r}")
                    continue
                try:
                    _obj, was_created = upsert_reservation_from_record(rec, platform=platform)
                    if was_created:
                        total_created += 1
                    else:
                        total_updated += 1
                except Exception as exc:
                    total_errors += 1
                    rid = rec.get("reservation_id", "?")
                    err_msgs.append(f"{path.name} #{rid}: {exc}")
                    self.stdout.write(self.style.ERROR(f"  ERROR {rid}: {exc}"))

        if dry:
            self.stdout.write(self.style.SUCCESS(f"Dry-run finished. Parsed rows shown above."))
            return

        self.stdout.write(
            self.style.SUCCESS(
                f"Done. created={total_created} updated={total_updated} errors={total_errors}"
            )
        )
        for m in err_msgs[:40]:
            self.stdout.write(self.style.WARNING(m))
        if len(err_msgs) > 40:
            self.stdout.write(self.style.WARNING(f"... {len(err_msgs) - 40} more errors"))
