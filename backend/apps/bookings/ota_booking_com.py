"""
Ingest Booking.com extranet scraper payloads into Reservation + guest notes meta.

Scraper output: ``booking.com_scraping/output/bookings_state.json`` or POST body from ``main.py``.
"""
from __future__ import annotations

import json
import logging
import re
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from django.conf import settings
from django.db import transaction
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


def _room_by_number(num: str) -> Room | None:
    """Match ``rooms.room_number`` with a few normalizations (leading zeros, int form)."""
    if not num:
        return None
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


def _resolve_room_by_label_room_name(label: str, low: str) -> Room | None:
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
    for pk, rn in (
        Room.objects.exclude(room_name__isnull=True)
        .exclude(room_name="")
        .values_list("id", "room_name")
    ):
        rn = (rn or "").strip()
        if len(rn) < 12:
            continue
        if rn.lower() in low:
            id_matches.append(pk)
    if len(id_matches) == 1:
        return Room.objects.filter(pk=id_matches[0]).first()
    return None


def resolve_room_for_ota(platform: Platform, booking_room_name: str) -> Room | None:
    """Pick a Room using admin-configured substring mappings, then parsed room numbers."""
    label = (booking_room_name or "").strip()
    if not label:
        return _fallback_room()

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
        room = _room_by_number(num)
        if room:
            return room

    room = _resolve_room_by_label_room_name(label, low)
    if room:
        return room

    return _fallback_room()


def _fallback_room() -> Room | None:
    num = getattr(settings, "BOOKING_COM_FALLBACK_ROOM_NUMBER", None) or ""
    num = str(num).strip()
    if num:
        return _room_by_number(num)
    return None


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


def upsert_reservation_from_record(
    record: dict[str, Any],
    *,
    platform: Platform | None = None,
) -> tuple[Reservation, bool]:
    """
    Create or update a Reservation from one scraper record.
    Returns (instance, created).
    """
    if record.get("reservation_fetch_error"):
        raise ValueError("Record has reservation_fetch_error; skip.")

    rid = str(record.get("reservation_id") or record.get("booking_number") or "").strip()
    if not rid:
        raise ValueError("Missing reservation_id")

    platform = platform or get_or_create_booking_platform()
    room = resolve_room_for_ota(platform, str(record.get("room_name") or ""))
    if not room:
        raise ValueError(
            "Could not resolve a Room. Configure OtaRoomMapping in admin or "
            "BOOKING_COM_FALLBACK_ROOM_NUMBER / ensure rooms exist."
        )

    check_in = _parse_date(record.get("checkin"))
    check_out = _parse_date(record.get("checkout"))
    if not check_in or not check_out or check_out <= check_in:
        raise ValueError("Invalid check_in / check_out")

    total = _dec(record.get("total_price_amount"))
    paid_online = bool(record.get("is_paid_online"))
    actually = total if paid_online else Decimal("0.00")

    defaults_notes_meta = _build_guest_meta(record)
    status = (record.get("reservation_status") or "").strip().lower()
    canceled = "cancel" in status or status in {"no_show", "cancelled", "canceled"}
    cd = _parse_date(record.get("cancellation_date"))
    cancelation_dt = None
    if canceled and cd:
        naive = datetime.combine(cd, datetime.min.time())
        cancelation_dt = timezone.make_aware(naive) if settings.USE_TZ else naive

    with transaction.atomic():
        res_defaults = {
            "room": room,
            "platform": platform,
            "user": None,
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

        obj, created = Reservation.objects.update_or_create(
            ota_source=OTA_SOURCE_BOOKING_COM,
            ota_reservation_id=rid,
            defaults=res_defaults,
        )
    text, meta = _split_guest_notes(obj.notes or "")
    meta.update(defaults_notes_meta)
    obj.notes = _merge_guest_notes(text, meta)
    obj.save(update_fields=["notes", "updated_at"])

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
            obj, was_created = upsert_reservation_from_record(raw, platform=platform)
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
