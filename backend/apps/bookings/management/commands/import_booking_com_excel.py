"""
Import Booking.com extranet Excel exports into **User** + **Reservation** + **TransactionLog**.

Reads ``.xls`` / ``.xlsx`` via ``booking_xls_import.sheet_to_records`` (xlrd 1.2 for ``.xls``,
openpyxl for ``.xlsx``) — **no pandas**, so no xlrd 2.x requirement from pandas.

Room resolution: ``resolve_room_for_ota`` (same as ``import_booking_com_xls``).
``ota_source`` is ``booking.com``.

Examples::

    python manage.py import_booking_com_excel --dry-run path/to/a.xls path/to/b.xls
    python manage.py import_booking_com_excel --fallback-room 102 --upsert path/to/a.xls path/to/b.xls
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import AuthProvider, User, UserType
from apps.accounts.phone_normalizer import (
    normalize_phone_try_regions,
    region_from_nationality,
)
from apps.bookings.booking_xls_import import sheet_to_records
from apps.bookings.models import (
    OTA_SOURCE_BOOKING_COM,
    Reservation,
    _merge_guest_notes,
    _split_guest_notes,
)
from apps.bookings.ota_booking_com import (
    _build_guest_meta,
    _room_by_number,
    build_ota_bulk_import_context,
    generate_secure_ota_import_password,
    get_or_create_booking_platform,
    resolve_room_for_ota,
    sync_booking_com_import_transaction_log,
)
def _clean_path_arg(raw: str) -> str:
    s = (raw or "").strip().strip('"').strip("'")
    s = s.replace("\r\n", " ").replace("\n", " ").replace("\r", " ")
    return " ".join(s.split()) if s else s


def _resolve_import_path(raw: str) -> Path:
    s = _clean_path_arg(raw)
    if not s:
        raise CommandError("Empty path.")
    repo_root = Path(settings.ROOT_DIR).resolve().parent
    p = Path(s).expanduser()
    p = (Path.cwd() / p).resolve() if not p.is_absolute() else p.resolve()
    if p.is_file():
        return p
    name = p.name
    alt = repo_root / "Docs" / "Old_Reservations" / name
    if name and alt.is_file():
        return alt
    raise CommandError(
        f"File not found: {p}\nTry: {alt} ({'exists' if alt.is_file() else 'missing'})"
    )


def _book_number(val) -> str:
    if val is None or val == "":
        return ""
    if isinstance(val, float) and val == int(val):
        return str(int(val))
    s = str(val).strip()
    if s.lower() == "nan":
        return ""
    if re.fullmatch(r"\d+\.0", s):
        return s[:-2]
    return s


def _normalize_ota_booking_id(val) -> str:
    """
    Canonical form for ``ota_reservation_id`` so Excel/DB lookups match seeded rows
    (strip, drop ``.0``, unify pure-numeric ids without leading zeros).
    """
    s = _book_number(val)
    if not s:
        return ""
    if re.fullmatch(r"\d+", s):
        return str(int(s))
    return s


def _phone_for_db(raw, country_hint: str) -> str | None:
    """E.164 for ``users.mobile``; ``country_hint`` is ISO2 or text from Excel guest country."""
    if raw is None or str(raw).strip() == "":
        return None
    hint = (country_hint or "").strip()
    region = hint.upper() if len(hint) == 2 and hint.isalpha() else region_from_nationality(hint)
    chain: list[str | None] = []
    if region:
        chain.append(region)
    for g in getattr(settings, "PHONE_NORMALIZE_GUESS_REGIONS", ()):
        if g and g not in chain:
            chain.append(g)
    return normalize_phone_try_regions(raw, chain)


def _clean_phone(val) -> str:
    if val is None or val == "":
        return ""
    s = re.sub(r"[^\d+]", "", str(val).strip())
    return s[:20]


def _parse_price(val) -> Decimal:
    if val is None or val == "":
        return Decimal("0.00")
    s = str(val).strip().replace(",", "")
    s = re.sub(r"\s*USD\s*$", "", s, flags=re.I).replace("USD", "")
    m = re.search(r"-?[\d.]+", s)
    if not m:
        return Decimal("0.00")
    try:
        return Decimal(m.group(0)).quantize(Decimal("0.01"))
    except InvalidOperation:
        return Decimal("0.00")


def _parse_date_only(val):
    if val is None or val == "":
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    s = str(val).strip()
    if not s or s.lower() == "nan":
        return None
    if " " in s:
        s = s.split()[0]
    if len(s) >= 10 and s[4] == "-":
        try:
            return date.fromisoformat(s[:10])
        except ValueError:
            pass
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(s[:10], fmt).date()
        except ValueError:
            continue
    return None


def _parse_cancel_dt(val):
    if val is None or val == "":
        return None
    s = str(val).strip()
    if not s or s.lower() == "nan":
        return None
    if " " in s:
        for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%d/%m/%Y %H:%M:%S"):
            try:
                naive = datetime.strptime(s[:19], fmt)
                if timezone.is_naive(naive) and settings.USE_TZ:
                    return timezone.make_aware(naive)
                return naive
            except ValueError:
                continue
    d = _parse_date_only(s)
    if d:
        naive = datetime.combine(d, datetime.min.time())
        if settings.USE_TZ:
            return timezone.make_aware(naive)
        return naive
    return None


def _synthetic_email(guest_name: str, book_no: str) -> str:
    """
    Must fit ``User.username`` (max 150) and stay a valid unique email; long names are hashed.
    """
    g = (guest_name or "").strip()
    parts = g.lower().replace(",", " ").split()[:6]
    email_parts = ".".join(parts) if parts else "guest"
    email_parts = re.sub(r"[^a-z0-9.]", "", email_parts)[:50] or "guest"
    candidate = f"{email_parts}.{book_no}@booking.com"
    if len(candidate) <= 150:
        return candidate[:254]
    digest = hashlib.sha256(f"{g}\0{book_no}".encode("utf-8")).hexdigest()[:14]
    return f"g.{book_no}.{digest}@booking.com"


def _split_name(guest_name: str) -> tuple[str, str]:
    g = (guest_name or "").strip()
    if not g:
        return "Guest", "User"
    parts = g.split()
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], parts[-1]


def _dedupe_records(records: list[dict]) -> tuple[list[dict], int]:
    seen: set[str] = set()
    out: list[dict] = []
    for rec in records:
        rid = _normalize_ota_booking_id(rec.get("reservation_id"))
        if not rid or rid in seen:
            continue
        seen.add(rid)
        row = dict(rec)
        row["reservation_id"] = rid
        out.append(row)
    dropped = len(records) - len(out)
    return out, dropped


class Command(BaseCommand):
    help = "Import Booking.com Excel files into reservations, users, and transaction logs."

    def add_arguments(self, parser):
        parser.add_argument(
            "excel_files",
            nargs="+",
            type=str,
            help="One or more .xls / .xlsx paths.",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Parse and validate only; no database writes.",
        )
        parser.add_argument(
            "--fallback-room",
            default="",
            help=(
                "Physical room_number to use when Unit type cannot be mapped "
                "(must exist in rooms). Same as env BOOKING_COM_FALLBACK_ROOM_NUMBER if unset here."
            ),
        )
        parser.add_argument(
            "--upsert",
            action="store_true",
            help=(
                "Update reservations that already exist for the same OTA id (merge notes meta, "
                "refresh dates/room/payment, attach user if missing). Creates transaction log if absent."
            ),
        )
        parser.add_argument(
            "--error-limit",
            type=int,
            default=40,
            help="Max per-row 'no room' messages to print (remainder counted in summary only).",
        )
        parser.add_argument(
            "--output-report",
            default="",
            help="If set, write a JSON summary (counts, paths) to this file after the run.",
        )

    def handle(self, *args, **options):
        dry = options["dry_run"]
        upsert = options["upsert"]
        error_limit = max(0, options["error_limit"])
        output_report = (options.get("output_report") or "").strip()
        # Extra try after resolve_room_for_ota (env fallback is already applied inside that function).
        cli_fallback = (options.get("fallback_room") or "").strip()
        paths = [_resolve_import_path(p) for p in options["excel_files"]]

        all_recs: list[dict] = []
        for path in paths:
            try:
                records, warnings = sheet_to_records(path)
            except Exception as exc:
                raise CommandError(f"Cannot read {path}: {exc}") from exc
            for w in warnings[:25]:
                self.stdout.write(self.style.WARNING(w))
            if len(warnings) > 25:
                self.stdout.write(
                    self.style.WARNING(f"... and {len(warnings) - 25} more row warnings")
                )
            for rec in records:
                r = dict(rec)
                r["ota_import_file"] = path.name
                r["ota_import_source"] = "booking.com_excel"
                all_recs.append(r)
            self.stdout.write(self.style.SUCCESS(f"Parsed {len(records)} data rows from {path.name}"))

        merged, dup_ct = _dedupe_records(all_recs)
        if dup_ct:
            self.stdout.write(self.style.WARNING(f"Dropped {dup_ct} rows (duplicate book numbers)"))

        platform = get_or_create_booking_platform()
        bulk_ctx = build_ota_bulk_import_context(platform)
        customer_type, _ = UserType.objects.get_or_create(type="Customer")

        imported = updated_res = updated_users = password_reset_required = skipped = dry_ok = 0
        no_room_errors = 0
        no_room_errors_logged = 0
        other_errors = 0
        used_fallback = 0

        for idx, rec in enumerate(merged):
            book_no = _normalize_ota_booking_id(rec.get("reservation_id"))
            try:
                if not book_no or book_no.lower() == "nan":
                    skipped += 1
                    continue

                existing_res = Reservation.objects.filter(
                    ota_source=OTA_SOURCE_BOOKING_COM,
                    ota_reservation_id=book_no,
                ).first()
                if existing_res is not None and not upsert:
                    skipped += 1
                    continue

                guest_name = (rec.get("guest_name") or "").strip()
                unit_type = (rec.get("room_name") or "").strip()

                room = resolve_room_for_ota(
                    platform,
                    unit_type,
                    mappings=bulk_ctx.mappings,
                    room_number_cache=bulk_ctx.room_number_cache,
                    cached_room_name_rows=bulk_ctx.room_name_rows,
                )
                if not room and cli_fallback:
                    room = _room_by_number(cli_fallback, cache=bulk_ctx.room_number_cache)
                    if room:
                        used_fallback += 1
                if not room:
                    no_room_errors += 1
                    if no_room_errors_logged < error_limit:
                        no_room_errors_logged += 1
                        hint = (
                            f"{book_no}: no room resolved for unit type. "
                            "Pass --fallback-room <room_number> (existing in DB) or set "
                            "BOOKING_COM_FALLBACK_ROOM_NUMBER / OtaRoomMapping. "
                            "Example: --fallback-room 102"
                        )
                        self.stdout.write(self.style.ERROR(hint))
                    continue

                check_in = _parse_date_only(rec.get("checkin"))
                check_out = _parse_date_only(rec.get("checkout"))
                if not check_in or not check_out or check_out <= check_in:
                    self.stdout.write(self.style.WARNING(f"{book_no}: invalid dates, skip"))
                    skipped += 1
                    continue

                email = _synthetic_email(guest_name, book_no)
                fn, ln = _split_name(guest_name)
                country = (rec.get("guest_country") or "").strip()
                if country.lower() == "nan":
                    country = ""

                status = (rec.get("reservation_status") or "ok").lower()
                canceled = (
                    "cancel" in status
                    or "fraudulent" in status
                    or "no_show" in status
                    or status in {"no_show", "cancelled", "canceled"}
                )

                total_payment = _parse_price(rec.get("total_price_amount"))
                actually_paid = Decimal("0.00") if canceled else total_payment

                meta = _build_guest_meta(rec)
                remarks = (rec.get("remarks") or "").strip()
                prefix_bits = []
                if remarks and remarks.lower() != "nan":
                    prefix_bits.append(remarks)
                tp = (rec.get("travel_purpose") or "").strip()
                if tp and tp.lower() != "nan":
                    prefix_bits.append(f"Travel purpose: {tp}")
                dev = (rec.get("device") or "").strip()
                if dev and dev.lower() != "nan":
                    prefix_bits.append(f"Device: {dev}")
                addr = (rec.get("guest_address") or "").strip()
                if addr and addr.lower() != "nan":
                    prefix_bits.append(f"Address: {addr}")
                notes_text = " | ".join(prefix_bits) if prefix_bits else ""

                if existing_res is not None and upsert:
                    text_old, meta_old = _split_guest_notes(existing_res.notes or "")
                    meta_merged = dict(meta_old)
                    for k, v in meta.items():
                        if v not in (None, "", []):
                            meta_merged[k] = v
                    human = " | ".join(x for x in (text_old.strip(), notes_text) if x)
                    notes = _merge_guest_notes(human, meta_merged)
                else:
                    notes = _merge_guest_notes(notes_text, meta)

                phone = _phone_for_db(rec.get("guest_phone"), country)

                cancel_dt = _parse_cancel_dt(rec.get("cancellation_date"))
                booked_by = (rec.get("booked_by") or "").strip()

                if dry:
                    self.stdout.write(
                        f"  [dry-run] {book_no} {check_in}→{check_out} room={room.room_number!r} "
                        f"guest={guest_name[:40]!r} canceled={canceled}"
                    )
                    dry_ok += 1
                    continue

                with transaction.atomic():
                    user, u_created = User.objects.get_or_create(
                        email=email,
                        defaults={
                            "username": email,
                            "first_name": fn[:100],
                            "last_name": (ln or fn)[:100],
                            "phone": phone or None,
                            "nationality": country or None,
                            "user_type": customer_type,
                            "auth_provider": AuthProvider.BOOKING_COM,
                            "is_verified": False,
                        },
                    )
                    if u_created:
                        user.set_password(generate_secure_ota_import_password())
                        user.save(update_fields=["password_hash"])
                        updated_users += 1
                        password_reset_required += 1
                    else:
                        patch = []
                        if phone and not (user.phone or "").strip():
                            user.phone = phone
                            patch.append("phone")
                        if country and not (user.nationality or "").strip():
                            user.nationality = country
                            patch.append("nationality")
                        if patch:
                            user.save(update_fields=patch)

                    res_defaults = {
                        "user": user,
                        "room": room,
                        "platform": platform,
                        "check_in": check_in,
                        "check_out": check_out,
                        "notes": notes,
                        "total_payment": total_payment,
                        "actually_paid": actually_paid,
                        "confirmed": not canceled,
                        "canceled": canceled,
                        "cancelation_date": cancel_dt if canceled else None,
                        "canceled_by": (
                            (booked_by[:100] if booked_by and booked_by.lower() != "nan" else None)
                            if canceled
                            else None
                        ),
                        "cancelation_policy_rate": Decimal("0.30") if canceled else Decimal("1.00"),
                    }
                    if upsert:
                        res, was_created = Reservation.objects.update_or_create(
                            ota_source=OTA_SOURCE_BOOKING_COM,
                            ota_reservation_id=book_no,
                            defaults=res_defaults,
                        )
                    else:
                        res = Reservation.objects.create(
                            **res_defaults,
                            ota_source=OTA_SOURCE_BOOKING_COM,
                            ota_reservation_id=book_no,
                        )
                        was_created = True

                    if was_created:
                        imported += 1
                    else:
                        updated_res += 1

                    txn_stats: dict[str, int] = {}
                    sync_booking_com_import_transaction_log(
                        res,
                        rec,
                        book_no,
                        total_payment,
                        canceled,
                        stats=txn_stats,
                        created_by="import_booking_com_excel",
                    )

                if imported % 100 == 0:
                    self.stdout.write(f"Imported {imported}…")

            except Exception as exc:
                other_errors += 1
                self.stdout.write(self.style.ERROR(f"Row {idx} ({book_no}): {exc}"))

        self.stdout.write(self.style.SUCCESS("=" * 60))
        no_room_suppressed = max(0, no_room_errors - no_room_errors_logged)
        self.stdout.write(
            self.style.SUCCESS(
                f"Done. created={imported} updated={updated_res} dry_run_rows={dry_ok} "
                f"new_users={updated_users} password_reset_required={password_reset_required} "
                f"skipped={skipped} no_room_errors={no_room_errors} "
                f"other_errors={other_errors} fallback_room_assignments={used_fallback} dry_run={dry}"
            )
        )
        self.stdout.write(
            self.style.WARNING(
                "Imported Booking.com users must use Forgot password / email link to set a password before full access."
            )
        )
        if no_room_suppressed > 0:
            self.stdout.write(
                self.style.WARNING(
                    f"({no_room_suppressed} further 'no room' lines not printed; "
                    "increase --error-limit or pass --fallback-room.)"
                )
            )
        self.stdout.write(
            self.style.NOTICE(
                "Without --upsert, existing OTA reservations are skipped. "
                "Use --upsert to refresh them and attach users. "
                "Use --fallback-room <nr> when many rows lack a mappable unit type."
            )
        )
        self.stdout.write(
            self.style.NOTICE(
                "SQL: ota_source = 'booking.com'; auth_provider = 'booking_com' on users."
            )
        )

        if output_report:
            report = {
                "command": "import_booking_com_excel",
                "dry_run": dry,
                "upsert": upsert,
                "paths": [str(p) for p in paths],
                "created": imported,
                "updated": updated_res,
                "dry_run_rows": dry_ok,
                "new_users": updated_users,
                "password_reset_required": password_reset_required,
                "skipped": skipped,
                "no_room_errors": no_room_errors,
                "other_errors": other_errors,
                "fallback_room_assignments": used_fallback,
            }
            outp = Path(output_report).expanduser()
            outp.parent.mkdir(parents=True, exist_ok=True)
            outp.write_text(json.dumps(report, indent=2, default=str), encoding="utf-8")
            self.stdout.write(self.style.SUCCESS(f"Report written: {outp.resolve()}"))
