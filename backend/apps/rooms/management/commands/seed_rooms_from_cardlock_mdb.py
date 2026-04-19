"""
Create missing Stayline ``rooms`` rows so CardLock ``RoomNo`` values match ``rooms.room_number``.

Reads ``[RoomInfo]`` from the same ``CardLock.mdb`` as ``CARDLOCK_DATABASE_PATH`` (or ``--mdb``).
Uses floor, price, and room type from CardLock; sensible defaults for capacity and area.

Usage (from ``skyline_booking/backend``)::

    python manage.py seed_rooms_from_cardlock_mdb
    python manage.py seed_rooms_from_cardlock_mdb --dry-run
    python manage.py seed_rooms_from_cardlock_mdb --mdb "E:/path/CardLock.mdb"

Then run ``python manage.py sync_cardlock_mdb`` (or your door_lock sync loop) again to attach locks.
"""
from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.door_locks.cardlock_mdb_poll import load_roominfo_rows_from_mdb
from apps.rooms.models import Room, RoomStatus, RoomType

# Must match PostgreSQL CHECK on public.room_type.type (see database/new_schema.sql: room_type_type_check).
_STAYLINE_ROOM_TYPE_LABELS = frozenset(
    ("Single", "Double", "Twin", "Suite", "Apartment", "Deluxe", "Premium")
)


def _resolve_cardlock_stype_to_stayline(cardlock_stype: str | None) -> str:
    """
    CardLock ``sType`` is free text (e.g. ``Standard``). The DB only allows seven labels.
    Map heuristically; unknown → ``Double``.
    """
    raw = " ".join(str(cardlock_stype or "").split()).strip()
    if not raw:
        return "Double"
    for label in _STAYLINE_ROOM_TYPE_LABELS:
        if raw.lower() == label.lower():
            return label
    low = raw.lower()
    if "suite" in low:
        return "Suite"
    if "apartment" in low or "apt" in low or "studio" in low:
        return "Apartment"
    if "twin" in low:
        return "Twin"
    if "single" in low:
        return "Single"
    if "deluxe" in low or "delux" in low:
        return "Deluxe"
    if "premium" in low:
        return "Premium"
    # Common CardLock / PMS labels
    if "standard" in low or "double" in low or "king" in low or "queen" in low:
        return "Double"
    return "Double"


def _get_room_type_for_cardlock(cardlock_stype: str | None) -> RoomType:
    label = _resolve_cardlock_stype_to_stayline(cardlock_stype)
    rt = RoomType.objects.filter(type__iexact=label).first()
    if rt:
        return rt
    return RoomType.objects.get_or_create(type=label)[0]


def _dedupe_roominfo(rows: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """One row per ``RoomNo`` (last row in MDB order wins)."""
    out: dict[str, dict[str, Any]] = {}
    for row in rows:
        rn = str(row.get("RoomNo") or "").strip()
        if not rn:
            continue
        out[rn] = row
    return out


def _row_to_defaults(row: dict[str, Any]) -> dict[str, Any]:
    room_no = str(row.get("RoomNo") or "").strip()[:20]
    if not room_no:
        raise ValueError("empty RoomNo")

    flr = row.get("FlrNo")
    try:
        floor = int(flr) if flr is not None else 1
    except (TypeError, ValueError):
        floor = 1

    price_raw = row.get("Price")
    try:
        if price_raw is None:
            price = Decimal("199.00")
        else:
            price = Decimal(str(float(price_raw))).quantize(Decimal("0.01"))
            if price < 0:
                price = Decimal("199.00")
    except (TypeError, ValueError, ArithmeticError):
        price = Decimal("199.00")

    stype_raw = str(row.get("sType") or "").strip()

    max_cards = row.get("MaxCards")
    try:
        capacity = int(max_cards) if max_cards is not None else 2
        capacity = max(1, min(capacity, 20))
    except (TypeError, ValueError):
        capacity = 2

    max_beds = min(capacity, 6)

    room_type = _get_room_type_for_cardlock(stype_raw)
    room_status = RoomStatus.objects.filter(status__iexact="available").first()

    # Keep CardLock label in name for staff (optional visibility).
    name_bits = [f"Room {room_no}"]
    if stype_raw and stype_raw.lower() != room_type.type.lower():
        name_bits.append(f"({stype_raw})")
    room_name = " ".join(name_bits)[:255]

    return {
        "room_number": room_no,
        "room_name": room_name,
        "building": None,
        "floor_number": floor,
        "capacity": capacity,
        "max_beds": max_beds,
        "area_m2": Decimal("28.0"),
        "bathrooms": 1,
        "room_type": room_type,
        "room_status": room_status,
        "websites_price_per_night": price,
        "is_available": True,
    }


class Command(BaseCommand):
    help = "Create Stayline rooms from CardLock RoomInfo so door-lock sync can match RoomNo."

    def add_arguments(self, parser):
        parser.add_argument(
            "--mdb",
            type=str,
            default="",
            help="Path to CardLock.mdb (default: CARDLOCK_DATABASE_PATH from settings/.env).",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Print actions without creating rows.",
        )

    def handle(self, *args, **options):
        mdb_arg = (options.get("mdb") or "").strip()
        dry = bool(options.get("dry_run"))

        rows = load_roominfo_rows_from_mdb(mdb_arg if mdb_arg else None)

        unique = _dedupe_roominfo(rows)
        self.stdout.write(self.style.NOTICE(f"CardLock RoomInfo: {len(rows)} rows, {len(unique)} unique room numbers."))

        created = 0
        skipped_existing = 0

        for room_no, row in sorted(unique.items(), key=lambda x: x[0]):
            if Room.objects.filter(room_number__iexact=room_no).exists():
                skipped_existing += 1
                continue
            try:
                defaults = _row_to_defaults(row)
            except ValueError:
                continue
            if dry:
                self.stdout.write(f"  [dry-run] would create room {defaults['room_number']} floor={defaults['floor_number']} type={defaults['room_type'].type} price={defaults['websites_price_per_night']}")
                created += 1
                continue
            with transaction.atomic():
                Room.objects.create(**defaults)
            created += 1
            self.stdout.write(self.style.SUCCESS(f"  Created room {defaults['room_number']} (floor {defaults['floor_number']}, {defaults['room_type'].type})"))

        self.stdout.write(
            self.style.SUCCESS(
                f"Done. created={created}, skipped_already_in_stayline={skipped_existing}, unique_in_mdb={len(unique)}"
            )
        )
        if created and not dry:
            self.stdout.write(
                self.style.WARNING(
                    "Next: run `python manage.py sync_cardlock_mdb` (or your door_lock_sync_service loop) to upsert door_lock rows for the new rooms."
                )
            )
