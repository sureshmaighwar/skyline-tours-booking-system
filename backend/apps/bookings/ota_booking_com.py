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
from apps.rooms.models import Room

logger = logging.getLogger(__name__)

ROOM_NUMBERS_IN_PARENS_RE = re.compile(r"\(([^)]*)\)")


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


def resolve_room_for_ota(platform: Platform, booking_room_name: str) -> Room | None:
    """Pick a Room using admin-configured substring mappings, then room numbers in parentheses."""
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

    for match in ROOM_NUMBERS_IN_PARENS_RE.findall(label):
        for part in re.split(r"[\s,;]+", match):
            part = part.strip()
            if not part:
                continue
            num = re.sub(r"[^\d]", "", part)
            if not num:
                continue
            room = Room.objects.filter(room_number=num).first()
            if room:
                return room
            room = Room.objects.filter(room_number__iexact=part).first()
            if room:
                return room

    return _fallback_room()


def _fallback_room() -> Room | None:
    num = getattr(settings, "BOOKING_COM_FALLBACK_ROOM_NUMBER", None) or ""
    num = str(num).strip()
    if num:
        r = Room.objects.filter(room_number=num).first()
        if r:
            return r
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
        "ota_length_of_stay": (record.get("length_of_stay") or "").strip() or None,
        "ota_guest_country": (record.get("guest_country") or "").strip() or None,
        "ota_total_price_formatted": (record.get("total_price_formatted") or "").strip() or None,
        "ota_booking_number": (record.get("booking_number") or "").strip() or None,
    }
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
    status = (record.get("reservation_status") or "").lower()
    canceled = status in {"cancelled", "canceled"}

    with transaction.atomic():
        obj, created = Reservation.objects.update_or_create(
            ota_source=OTA_SOURCE_BOOKING_COM,
            ota_reservation_id=rid,
            defaults={
                "room": room,
                "platform": platform,
                "user": None,
                "check_in": check_in,
                "check_out": check_out,
                "total_payment": total,
                "actually_paid": actually,
                "confirmed": not canceled and status in {"", "ok", "confirmed"},
                "canceled": canceled,
                "hold": False,
            },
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
