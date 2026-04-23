"""
Ingest Booking.com extranet scraper payloads into Reservation + guest notes meta.

Scraper output: ``booking.com_scraping/output/bookings_state.json`` or POST body from ``main.py``.
"""
from __future__ import annotations

import hashlib
import json
import logging
import re
import secrets
import string
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from django.conf import settings
from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from apps.bookings.models import (
    OTA_SOURCE_BOOKING_COM,
    OtaRoomMapping,
    Platform,
    Reservation,
    _merge_guest_notes,
    _split_guest_notes,
)
from apps.rooms.models import Room, RoomType

logger = logging.getLogger(__name__)


def generate_secure_ota_import_password(length: int = 32) -> str:
    """Cryptographically random password for OTA-imported users (must reset before full access)."""
    alphabet = string.ascii_letters + string.digits + "!@#$%^&*"
    return "".join(secrets.choice(alphabet) for _ in range(length))


# Built-in fallback when admin ``OtaRoomMapping`` rows are missing: map Booking.com
# "Unit type" / room title text to the first physical ``Room`` of that ``RoomType``.
_UNIT_KEYWORD_TO_TYPE: tuple[tuple[str, str], ...] = (
    ("twin", "Twin"),
    ("double", "Double"),
    ("single", "Single"),
    ("suite", "Suite"),
    ("apartment", "Apartment"),
    ("deluxe", "Deluxe"),
    ("premium", "Premium"),
)

# Longer phrases first so we match Booking.com "Unit type" strings before generic keywords.
_UNIT_PHRASE_TO_TYPE: tuple[tuple[str, str], ...] = (
    ("single room with private bathroom", "Single"),
    ("double room with private bathroom", "Double"),
    ("twin room with private bathroom", "Twin"),
    ("twin room with bathroom", "Twin"),
    ("double room with bathroom", "Double"),
    ("single room with bathroom", "Single"),
    ("twin room with", "Twin"),
    ("double room with", "Double"),
    ("single room with", "Single"),
    ("twin room", "Twin"),
    ("double room", "Double"),
    ("single room", "Single"),
)

ROOM_NUMBERS_IN_PARENS_RE = re.compile(r"\(([^)]*)\)")
# Standalone 3–4 digit codes (typical hotel room numbers on Booking.com)
_STANDALONE_3_4_DIGITS_RE = re.compile(r"(?<![0-9])(\d{3,4})(?![0-9])")


def _parse_date(value: Any):
    if not value:
        return None
    if hasattr(value, "year"):
        return value
    s = str(value).strip()[:10]
    try:
        return datetime.strptime(s, "%Y-%m-%d").date()
    except ValueError:
        return None


def _dec(value: Any) -> Decimal:
    if value is None or value == "":
        return Decimal("0.00")
    try:
        return Decimal(str(value)).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError):
        return Decimal("0.00")


def get_or_create_booking_platform() -> Platform:
    return Platform.objects.filter(name__iexact="Booking.com").first() or Platform.objects.create(
        name="Booking.com",
        description="Imported from Booking.com extranet / email scraper",
        commission_rate=Decimal("0.1500"),
        usd_exchange_rate=Decimal("1.0000"),
        is_active=True,
    )


def _year_like_room_code(num: str) -> bool:
    """Avoid treating years (2019–2099) as room numbers when scanning free text."""
    if len(num) == 4 and num.startswith(("19", "20")) and num.isdigit():
        y = int(num)
        return 1900 <= y <= 2099
    return False


def _iter_room_number_candidates(label: str) -> list[str]:
    """
    Build ordered unique digit tokens from Booking ``room_name`` / ``Unit type`` strings.

    1) Contents of each ``(...)`` segment, split on comma/space/semicolon/slash/pipe.
    2) Standalone 3–4 digit runs anywhere in the string (skips obvious years).
    """
    seen: set[str] = set()
    ordered: list[str] = []

    def _push(raw: str) -> None:
        raw = (raw or "").strip()
        if not raw:
            return
        if not raw.isdigit():
            return
        if raw in seen:
            return
        seen.add(raw)
        ordered.append(raw)

    for inner in ROOM_NUMBERS_IN_PARENS_RE.findall(label):
        for part in re.split(r"[\s,;/|]+", inner):
            part = part.strip()
            if not part:
                continue
            digits = re.sub(r"[^\d]", "", part)
            if digits:
                _push(digits)

    for m in _STANDALONE_3_4_DIGITS_RE.finditer(label):
        digits = m.group(1)
        # Avoid years in free text; parenthetical lists are handled above.
        if _year_like_room_code(digits):
            continue
        _push(digits)

    return ordered


def _room_by_number(num: str, cache: dict[str, Room | None] | None = None) -> Room | None:
    """Match ``rooms.room_number`` with a few normalizations (leading zeros, int form)."""
    if not num:
        return None
    if cache is not None and num in cache:
        return cache[num]
    variants: list[str] = []
    seen: set[str] = set()

    def _add(s: str) -> None:
        s = (s or "").strip()
        if not s or s in seen:
            return
        seen.add(s)
        variants.append(s)

    _add(num)
    stripped = num.lstrip("0")
    if stripped:
        _add(stripped)
    if num.isdigit():
        n = int(num)
        _add(str(n))
        for width in (2, 3, 4):
            _add(str(n).zfill(width))

    for v in variants:
        r = Room.objects.filter(room_number=v).first() or Room.objects.filter(
            room_number__iexact=v
        ).first()
        if r:
            return r
    return None


def _first_room_for_room_type_name(type_name: str) -> Room | None:
    rt = RoomType.objects.filter(type__iexact=type_name).first()
    if rt is None:
        return None
    return Room.objects.filter(room_type=rt).order_by("id").first()


def _resolve_room_by_booking_unit_keywords(
    low: str,
    *,
    room_number_cache: dict[str, Room | None] | None = None,
) -> Room | None:
    """
    Match Booking.com unit-type phrases (e.g. 'Twin Room with Bathroom') to a Stayline room type.

    If the ``RoomType`` exists but there is no physical ``Room`` row (common on small properties),
    use ``BOOKING_COM_FALLBACK_ROOM_NUMBER`` when set (same as other resolve paths).
    """
    for needle, rtype in _UNIT_PHRASE_TO_TYPE:
        if needle in low:
            room = _first_room_for_room_type_name(rtype)
            if room:
                return room
            fb = _fallback_room(room_number_cache=room_number_cache)
            if fb:
                logger.warning(
                    "ota_room_keyword_matched_no_physical_room needle=%r room_type=%r — using "
                    "BOOKING_COM_FALLBACK_ROOM_NUMBER for room_id=%s",
                    needle,
                    rtype,
                    fb.pk,
                )
                return fb
    for needle, rtype in _UNIT_KEYWORD_TO_TYPE:
        if needle in low:
            room = _first_room_for_room_type_name(rtype)
            if room:
                return room
            fb = _fallback_room(room_number_cache=room_number_cache)
            if fb:
                logger.warning(
                    "ota_room_keyword_matched_no_physical_room needle=%r room_type=%r — using "
                    "BOOKING_COM_FALLBACK_ROOM_NUMBER for room_id=%s",
                    needle,
                    rtype,
                    fb.pk,
                )
                return fb
    return None


def _resolve_room_by_label_room_name(
    label: str,
    low: str,
    *,
    cached_room_name_rows: list[tuple[int, str]] | None = None,
) -> Room | None:
    """
    When Booking ``Unit type`` has no resolvable room numbers, try DB ``room_name`` /
    ``room_type`` and single unambiguous substring matches.
    """
    primary = label.split("(", 1)[0].strip()
    primary = re.sub(r"^\d+\s*[-–]?\s*bedrooms?\s+", "", primary, flags=re.I)
    primary = re.sub(r"^\d+\s+rooms?\s+", "", primary, flags=re.I)
    primary = primary.strip(" -–,")
    if len(primary) >= 3:
        qs = Room.objects.filter(room_name__iexact=primary)
        if qs.count() == 1:
            return qs.first()
        if not qs.exists():
            qs_ic = Room.objects.filter(room_name__icontains=primary)
            if qs_ic.count() == 1:
                return qs_ic.first()

        rt = RoomType.objects.filter(type__iexact=primary).first()
        if rt is not None:
            rqs = Room.objects.filter(room_type=rt)
            if rqs.count() == 1:
                return rqs.first()

    # Exactly one room whose name is contained in the Booking label (long names only).
    id_matches: list[int] = []
    rows = cached_room_name_rows
    if rows is None:
        rows = list(
            Room.objects.exclude(room_name__isnull=True)
            .exclude(room_name="")
            .values_list("id", "room_name")
        )
    for pk, rn in rows:
        rn = (rn or "").strip()
        if len(rn) < 12:
            continue
        if rn.lower() in low:
            id_matches.append(pk)
    if len(id_matches) == 1:
        return Room.objects.filter(pk=id_matches[0]).first()
    return None


def resolve_room_for_ota(
    platform: Platform,
    booking_room_name: str,
    *,
    mappings: list[OtaRoomMapping] | None = None,
    room_number_cache: dict[str, Room | None] | None = None,
    cached_room_name_rows: list[tuple[int, str]] | None = None,
) -> Room | None:
    """
    Pick a Room using admin-configured substring mappings, then parsed room numbers.

    For bulk XLS/API imports, pass ``mappings`` / ``cached_room_name_rows`` / ``room_number_cache``
    from :func:`build_ota_bulk_import_context` to avoid repeated identical DB queries per row.
    """
    label = (booking_room_name or "").strip()
    if not label:
        return _fallback_room(room_number_cache=room_number_cache)

    if mappings is None:
        mappings = list(
            OtaRoomMapping.objects.filter(platform=platform)
            .select_related("room")
            .order_by("-priority", "-id")
        )
    low = label.lower()
    for m in mappings:
        if m.match_substring.lower() in low:
            return m.room

    for num in _iter_room_number_candidates(label):
        room = _room_by_number(num, cache=room_number_cache)
        if room:
            return room

    room = _resolve_room_by_booking_unit_keywords(low, room_number_cache=room_number_cache)
    if room:
        return room

    room = _resolve_room_by_label_room_name(label, low, cached_room_name_rows=cached_room_name_rows)
    if room:
        return room

    fb = _fallback_room(room_number_cache=room_number_cache)
    if fb:
        return fb

    logger.warning(
        "ota_room_unresolved label=%r — add Admin → OTA room mappings, a room number in the "
        "title, keywords matching a RoomType with at least one Room, or set "
        "BOOKING_COM_FALLBACK_ROOM_NUMBER in settings.",
        (label or "")[:300],
    )
    return None


def _fallback_room(room_number_cache: dict[str, Room | None] | None = None) -> Room | None:
    num = getattr(settings, "BOOKING_COM_FALLBACK_ROOM_NUMBER", None) or ""
    num = str(num).strip()
    if num:
        return _room_by_number(num, cache=room_number_cache)
    return None


@dataclass(slots=True)
class OtaBulkImportContext:
    """Shared DB lookups for many ``upsert_reservation_from_record`` calls (XLS ingest, admin import)."""

    platform: Platform
    mappings: list[OtaRoomMapping]
    room_name_rows: list[tuple[int, str]]
    room_number_cache: dict[str, Room | None]


def build_ota_bulk_import_context(platform: Platform) -> OtaBulkImportContext:
    mappings = list(
        OtaRoomMapping.objects.filter(platform=platform)
        .select_related("room")
        .order_by("-priority", "-id")
    )
    room_name_rows = list(
        Room.objects.exclude(room_name__isnull=True)
        .exclude(room_name="")
        .values_list("id", "room_name")
    )
    return OtaBulkImportContext(
        platform=platform,
        mappings=mappings,
        room_name_rows=room_name_rows,
        room_number_cache={},
    )


def _split_guest_name(name: str) -> tuple[str, str]:
    name = (name or "").strip()
    if not name:
        return "", ""
    parts = name.split(None, 1)
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], parts[1]


def _build_guest_meta(record: dict[str, Any]) -> dict[str, Any]:
    def _nz_str(key: str) -> str | None:
        v = record.get(key)
        if v is None:
            return None
        s = str(v).strip()
        return s or None

    gfn, gln = _split_guest_name(record.get("guest_name") or "")
    meta: dict[str, Any] = {
        "guest_first_name": gfn,
        "guest_last_name": gln,
        "guest_email": (record.get("guest_email") or "").strip() or None,
        "guest_phone": (record.get("guest_phone") or "").strip() or None,
        "is_guest_booking": True,
        "ota_extranet_url": (record.get("top_link") or record.get("reservation_page_url") or "").strip()
        or None,
        "ota_property_name": (record.get("property_name") or "").strip() or None,
        "ota_room_label": (record.get("room_name") or "").strip() or None,
        "ota_meal_plan": (record.get("meal_plan") or "").strip() or None,
        "ota_currency": (record.get("total_price_currency") or "").strip() or None,
        "ota_commission_formatted": (record.get("commission_original_formatted") or "").strip() or None,
        "ota_synced_at": timezone.now().isoformat(),
        "ota_adults": _nz_str("adults"),
        "ota_children": _nz_str("children"),
        "ota_book_date": (record.get("book_date") or "").strip() or None,
        "ota_length_of_stay": (
            (record.get("length_of_stay") or record.get("duration_nights") or "").strip() or None
        ),
        "ota_guest_country": (record.get("guest_country") or "").strip() or None,
        "ota_total_price_formatted": (record.get("total_price_formatted") or "").strip() or None,
        "ota_booking_number": (record.get("booking_number") or "").strip() or None,
    }
    if record.get("guest_address"):
        ga = str(record.get("guest_address") or "").strip()
        if ga:
            meta["ota_guest_address"] = ga[:500]

    def _clip(key: str, n: int) -> str | None:
        v = _nz_str(key)
        if not v:
            return None
        return v[:n]

    if _nz_str("booked_by"):
        meta["ota_booked_by"] = _clip("booked_by", 200)
    if _nz_str("rooms_count"):
        meta["ota_rooms_count"] = _clip("rooms_count", 20)
    if _nz_str("persons"):
        meta["ota_persons"] = _clip("persons", 20)
    if _nz_str("children_ages"):
        meta["ota_children_ages"] = _clip("children_ages", 200)
    cp = _clip("commission_percent", 40)
    ca = _clip("commission_amount", 40)
    if cp:
        meta["ota_commission_percent"] = cp
    if ca:
        meta["ota_commission_amount"] = ca
    if cp or ca:
        meta["ota_commission_formatted"] = " ".join(x for x in (cp, ca) if x)
    if _nz_str("payment_status_text"):
        meta["ota_payment_status"] = _clip("payment_status_text", 120)
    if _nz_str("payment_method"):
        meta["ota_payment_method"] = _clip("payment_method", 200)
    if _nz_str("remarks"):
        meta["ota_remarks"] = _clip("remarks", 2000)
    if _nz_str("travel_purpose"):
        meta["ota_travel_purpose"] = _clip("travel_purpose", 120)
    if _nz_str("device"):
        meta["ota_device"] = _clip("device", 80)
    if _nz_str("cancellation_date"):
        meta["ota_cancellation_date"] = _clip("cancellation_date", 40)

    if record.get("ota_import_file"):
        meta["ota_import_file"] = str(record["ota_import_file"])[:300]
    if record.get("ota_import_source"):
        meta["ota_import_source"] = str(record["ota_import_source"])[:120]
    charges = record.get("charges")
    if charges:
        try:
            meta["ota_charges_json"] = json.dumps(charges)
        except (TypeError, ValueError):
            pass
    return {k: v for k, v in meta.items() if v not in (None, "", [])}


def _synthetic_ota_guest_email(guest_name: str, book_no: str) -> str:
    """Stable unique email per Booking.com reservation id (fits ``User`` constraints)."""
    g = (guest_name or "").strip()
    parts = g.lower().replace(",", " ").split()[:6]
    email_parts = ".".join(parts) if parts else "guest"
    email_parts = re.sub(r"[^a-z0-9.]", "", email_parts)[:50] or "guest"
    candidate = f"{email_parts}.{book_no}@booking.com"
    if len(candidate) <= 150:
        return candidate[:254]
    digest = hashlib.sha256(f"{g}\0{book_no}".encode("utf-8")).hexdigest()[:14]
    return f"g.{book_no}.{digest}@booking.com"


def _split_display_guest_name(guest_name: str) -> tuple[str, str]:
    g = (guest_name or "").strip()
    if not g:
        return "Guest", "User"
    parts = g.split()
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], parts[-1]


def _split_display_guest_name_full(guest_name: str) -> tuple[str, str, str]:
    """First, middle, last for multi-word guest names (Excel imports)."""
    g = (guest_name or "").strip()
    if not g:
        return "Guest", "", "User"
    parts = g.split()
    if len(parts) == 1:
        return parts[0], "", ""
    if len(parts) == 2:
        return parts[0], "", parts[1]
    return parts[0], " ".join(parts[1:-1]), parts[-1]


def _phone_for_ota_guest(raw: Any, country_hint: str) -> str | None:
    from apps.accounts.phone_normalizer import normalize_phone_try_regions, region_from_nationality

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


def _ensure_payment_transaction_type():
    from apps.payments.models import TransactionType

    t = TransactionType.objects.filter(type__iexact="Payment").first()
    if t:
        return t
    next_id = (TransactionType.objects.aggregate(m=Max("id"))["m"] or 0) + 1
    return TransactionType.objects.create(id=next_id, type="Payment")


def _ensure_booking_com_transaction_source():
    from apps.payments.models import TransactionSource

    s = TransactionSource.objects.filter(source__iexact="Booking.com").first()
    if s:
        return s
    next_id = (TransactionSource.objects.aggregate(m=Max("id"))["m"] or 0) + 1
    return TransactionSource.objects.create(id=next_id, source="Booking.com")


def _map_payment_status_to_transaction_status(raw: str | None) -> str:
    s = (raw or "").strip().lower()
    if not s:
        return "completed"
    if "fail" in s or "declin" in s:
        return "failed"
    if "pending" in s or "processing" in s:
        return "pending"
    if "refund" in s:
        return "refunded"
    return "completed"


def _posted_ledger_sum_excluding_statuses(reservation_id: int) -> Decimal:
    """Match ``update_reservation_actually_paid`` trigger: sum amounts excluding failed/cancelled/pending."""
    from django.db.models import Sum
    from django.db.models.functions import Coalesce

    from apps.payments.models import TransactionLog

    return TransactionLog.objects.filter(reservation_id=reservation_id).exclude(
        transaction_status__in=["failed", "cancelled", "pending"],
    ).aggregate(s=Coalesce(Sum("amount"), Decimal("0.00")))["s"]


def _ensure_total_payment_covers_import_ledger(
    reservation: Reservation,
    *,
    replace_prev_amount: Decimal | None,
    new_amount: Decimal,
) -> None:
    """
    Raise ``total_payment`` before writing the import ledger row so the DB trigger that sets
    ``actually_paid`` from SUM(transactions_log) cannot violate ``actually_paid <= total_payment``.
    """
    reservation.refresh_from_db(fields=["total_payment"])
    prev = replace_prev_amount if replace_prev_amount is not None else Decimal("0.00")
    current_sum = _posted_ledger_sum_excluding_statuses(reservation.id)
    projected = current_sum - prev + new_amount
    cap = max(reservation.total_payment, projected)
    if cap > reservation.total_payment:
        Reservation.objects.filter(pk=reservation.pk).update(total_payment=cap)


def sync_booking_com_import_transaction_log(
    reservation: Reservation,
    record: dict[str, Any],
    rid: str,
    total: Decimal,
    canceled: bool,
    *,
    stats: dict[str, int] | None = None,
    created_by: str = "upsert_reservation_from_record",
) -> None:
    """
    Create or update the canonical import ``TransactionLog`` row (``payment_reference`` =
    ``BOOKING-COM-{rid}``). Deletes that row when the reservation is canceled (spreadsheet import).
    """
    from apps.payments.models import TransactionLog

    ref = f"BOOKING-COM-{rid}"[:100]
    pay_type = _ensure_payment_transaction_type()
    pay_src = _ensure_booking_com_transaction_source()

    if canceled:
        deleted, _ = TransactionLog.objects.filter(reservation=reservation, payment_reference=ref).delete()
        if deleted and stats is not None:
            stats["transactions_deleted"] = stats.get("transactions_deleted", 0) + int(deleted)
        return

    pay_m = (record.get("payment_method") or "").strip()
    if not pay_m or pay_m.lower() == "nan":
        pay_m = "Booking.com"
    pst = _map_payment_status_to_transaction_status(record.get("payment_status_text"))

    txn = TransactionLog.objects.filter(reservation=reservation, payment_reference=ref).first()
    if txn:
        prev_amt = txn.amount
        _ensure_total_payment_covers_import_ledger(reservation, replace_prev_amount=prev_amt, new_amount=total)
        txn.transaction_type = pay_type
        txn.transaction_source = pay_src
        txn.amount = total
        txn.payment_method = pay_m[:50]
        txn.transaction_status = pst[:20]
        txn.notes = f"Imported Booking.com reservation {rid}"
        txn.save(
            update_fields=[
                "transaction_type",
                "transaction_source",
                "amount",
                "payment_method",
                "transaction_status",
                "notes",
                "updated_at",
            ]
        )
        if stats is not None:
            stats["transactions_synced"] = stats.get("transactions_synced", 0) + 1
        return

    _ensure_total_payment_covers_import_ledger(reservation, replace_prev_amount=None, new_amount=total)

    TransactionLog.objects.create(
        reservation=reservation,
        transaction_type=pay_type,
        transaction_source=pay_src,
        amount=total,
        payment_method=pay_m[:50],
        payment_reference=ref,
        transaction_status=pst[:20],
        notes=f"Imported Booking.com reservation {rid}",
        created_by=created_by[:100],
    )
    if stats is not None:
        stats["transactions_created"] = stats.get("transactions_created", 0) + 1


def upsert_reservation_from_record(
    record: dict[str, Any],
    *,
    platform: Platform | None = None,
    bulk: OtaBulkImportContext | None = None,
    create_user: bool = False,
    create_transaction_log: bool = False,
    skip_if_exists: bool = False,
    stats: dict[str, int] | None = None,
) -> tuple[Reservation, bool]:
    """
    Create or update a Reservation from one scraper record.
    Returns (instance, created).

    Pass ``bulk`` from :func:`build_ota_bulk_import_context` when importing many rows in one request
    to prefetch OTA mappings and room-name rows (large speedup vs per-row queries).

    ``create_user`` / ``create_transaction_log`` default False so live scraper ingest is unchanged.

    ``skip_if_exists``: when True, return the existing row without updating when the OTA id exists.

    ``stats``: optional dict; increments ``users_created`` / ``transactions_created`` when applicable.
    """
    if record.get("reservation_fetch_error"):
        raise ValueError("Record has reservation_fetch_error; skip.")

    rid = str(record.get("reservation_id") or record.get("booking_number") or "").strip()
    if not rid:
        raise ValueError("Missing reservation_id")

    if bulk is not None:
        platform = bulk.platform
    else:
        platform = platform or get_or_create_booking_platform()

    if skip_if_exists:
        existing = Reservation.objects.filter(
            ota_source=OTA_SOURCE_BOOKING_COM,
            ota_reservation_id=rid,
        ).first()
        if existing is not None:
            return existing, False

    if bulk is not None:
        room = resolve_room_for_ota(
            platform,
            str(record.get("room_name") or ""),
            mappings=bulk.mappings,
            room_number_cache=bulk.room_number_cache,
            cached_room_name_rows=bulk.room_name_rows,
        )
    else:
        room = resolve_room_for_ota(platform, str(record.get("room_name") or ""))
    if not room:
        raise ValueError(
            "Could not resolve a Room for this row. In Admin → OTA room mappings, add a "
            "substring for the Booking.com unit type; put a room number in parentheses in the "
            "export; ensure each RoomType used by Booking has at least one physical Room; or set "
            "BOOKING_COM_FALLBACK_ROOM_NUMBER to a default room number."
        )

    check_in = _parse_date(record.get("checkin"))
    check_out = _parse_date(record.get("checkout"))
    if not check_in or not check_out or check_out <= check_in:
        raise ValueError("Invalid check_in / check_out")

    total = _dec(record.get("total_price_amount"))
    src = (record.get("ota_import_source") or "").lower()
    is_sheet_import = any(x in src for x in ("xls", "excel", "admin_ui", "spreadsheet"))
    status = (record.get("reservation_status") or "").strip().lower()
    canceled = (
        "cancel" in status
        or status in {"no_show", "cancelled", "canceled", "fraudulent"}
        or "fraudulent" in status
    )
    if is_sheet_import:
        actually = Decimal("0.00") if canceled else total
    else:
        paid_online = bool(record.get("is_paid_online"))
        actually = total if paid_online else Decimal("0.00")

    defaults_notes_meta = _build_guest_meta(record)
    cd = _parse_date(record.get("cancellation_date"))
    cancelation_dt = None
    if canceled and cd:
        naive = datetime.combine(cd, datetime.min.time())
        cancelation_dt = timezone.make_aware(naive) if settings.USE_TZ else naive

    guest_user = None
    if create_user:
        from apps.accounts.models import AuthProvider, User, UserType

        guest_name = (record.get("guest_name") or "").strip()
        email = _synthetic_ota_guest_email(guest_name, rid)
        if is_sheet_import:
            fn, mn, ln = _split_display_guest_name_full(guest_name)
            if not ln:
                ln = fn or "User"
        else:
            fn, ln = _split_display_guest_name(guest_name)
            mn = ""
            if not ln:
                ln = "User"
        country = (record.get("guest_country") or "").strip()
        if country.lower() == "nan":
            country = ""
        phone = _phone_for_ota_guest(record.get("guest_phone"), country)
        customer_type, _ = UserType.objects.get_or_create(type="Customer")
        guest_user, u_created = User.objects.get_or_create(
            email=email,
            defaults={
                "username": email,
                "first_name": (fn or "Guest")[:100],
                "middle_name": (mn[:100] if mn else None),
                "last_name": ((ln or fn) or "User")[:100],
                "phone": phone or None,
                "nationality": country or None,
                "user_type": customer_type,
                "auth_provider": AuthProvider.BOOKING_COM,
                "is_verified": False,
            },
        )
        if u_created:
            guest_user.set_password(generate_secure_ota_import_password())
            guest_user.save(update_fields=["password_hash"])
            if stats is not None:
                stats["users_created"] = stats.get("users_created", 0) + 1
                stats["password_reset_required"] = stats.get("password_reset_required", 0) + 1
        elif is_sheet_import:
            patch: list[str] = []
            if phone:
                guest_user.phone = phone
                patch.append("phone")
            if country:
                guest_user.nationality = country[:100]
                patch.append("nationality")
            if fn:
                guest_user.first_name = fn[:100]
                patch.append("first_name")
            guest_user.middle_name = mn[:100] if mn else None
            patch.append("middle_name")
            if ln:
                guest_user.last_name = ln[:100]
                patch.append("last_name")
            if patch:
                guest_user.save(update_fields=patch)
        else:
            patch = []
            if phone and not (guest_user.phone or "").strip():
                guest_user.phone = phone
                patch.append("phone")
            if country and not (guest_user.nationality or "").strip():
                guest_user.nationality = country
                patch.append("nationality")
            if patch:
                guest_user.save(update_fields=patch)

    link_user = guest_user if create_user else None
    if link_user is None:
        prior = Reservation.objects.filter(
            ota_source=OTA_SOURCE_BOOKING_COM,
            ota_reservation_id=rid,
        ).first()
        if prior is not None and prior.user_id:
            link_user = prior.user

    with transaction.atomic():
        res_defaults = {
            "room": room,
            "platform": platform,
            "user": link_user,
            "check_in": check_in,
            "check_out": check_out,
            "total_payment": total,
            "actually_paid": actually,
            "confirmed": not canceled,
            "canceled": canceled,
            "hold": False,
        }
        if canceled and cancelation_dt is not None:
            res_defaults["cancelation_date"] = cancelation_dt
        elif not canceled:
            res_defaults["cancelation_date"] = None

        if is_sheet_import:
            bb = (record.get("booked_by") or "").strip()
            if bb and bb.lower() != "nan":
                if canceled:
                    res_defaults["canceled_by"] = bb[:100]
                else:
                    res_defaults["confirmed_by"] = bb[:100]

        obj, created = Reservation.objects.update_or_create(
            ota_source=OTA_SOURCE_BOOKING_COM,
            ota_reservation_id=rid,
            defaults=res_defaults,
        )
        text, meta = _split_guest_notes(obj.notes or "")
        meta.update(defaults_notes_meta)
        obj.notes = _merge_guest_notes(text, meta)
        obj.save(update_fields=["notes", "updated_at"])

        if create_transaction_log:
            sync_booking_com_import_transaction_log(obj, record, rid, total, canceled, stats=stats)

    return obj, created


def ingest_payload(
    payload: dict[str, Any],
    *,
    reconcile: bool | None = None,
) -> dict[str, Any]:
    """
    Process scraper API payload: ``{ "bookings": [ {...}, ... ] }``.

    If ``reconcile`` is True (default from settings), mark OTA reservations absent
    from this snapshot as canceled (full sync from scraper state).
    """
    if reconcile is None:
        reconcile = getattr(settings, "BOOKING_COM_RECONCILE_ON_INGEST", True)

    bookings = payload.get("bookings")
    if bookings is None and "bookings_state" in payload:
        bookings = list(payload["bookings_state"].values())
    if not isinstance(bookings, list):
        bookings = []

    platform = get_or_create_booking_platform()
    bulk_ctx = build_ota_bulk_import_context(platform)
    created = updated = errors = skipped = 0
    received_ids: set[str] = set()
    err_msgs: list[str] = []

    for raw in bookings:
        if not isinstance(raw, dict):
            skipped += 1
            continue
        if raw.get("reservation_fetch_error"):
            skipped += 1
            continue
        rid = str(raw.get("reservation_id") or raw.get("booking_number") or "").strip()
        if rid:
            received_ids.add(rid)
        try:
            obj, was_created = upsert_reservation_from_record(raw, bulk=bulk_ctx)
            if was_created:
                created += 1
            else:
                updated += 1
        except Exception as exc:
            errors += 1
            err_msgs.append(f"{rid or '?'}: {exc}")
            logger.warning("OTA ingest row failed: %s", exc)

    canceled = 0
    if reconcile and received_ids:
        qs = Reservation.objects.filter(
            ota_source=OTA_SOURCE_BOOKING_COM,
            canceled=False,
        ).exclude(ota_reservation_id__in=received_ids)
        now = timezone.now()
        canceled = qs.update(
            canceled=True,
            cancelation_date=now,
            canceled_by="booking.com_scraper_reconcile",
            cancelation_note="Removed from active Booking.com extranet snapshot.",
        )

    return {
        "created": created,
        "updated": updated,
        "skipped": skipped,
        "errors": errors,
        "reconciled_canceled": canceled,
        "received_ids_count": len(received_ids),
        "error_messages": err_msgs[:50],
    }


def ingest_bookings_state_file(path: str, *, reconcile: bool | None = None) -> dict[str, Any]:
    """Load ``bookings_state.json`` (object keyed by res_id)."""
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    if isinstance(data, dict) and not isinstance(data.get("bookings"), list):
        payload = {"bookings": list(data.values())}
    else:
        payload = data if isinstance(data, dict) else {"bookings": []}
    return ingest_payload(payload, reconcile=reconcile)
