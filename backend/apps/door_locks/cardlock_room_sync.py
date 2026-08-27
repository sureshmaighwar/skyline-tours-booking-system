"""
Link CardLock MDB RoomInfo sync events to Stayline DoorLock rows.

website_sync posts rows to /api/integrations/cardlock/events/; we persist CardLockInboundEvent
and upsert DoorLock when RoomNo matches an existing rooms.Room.room_number.
"""
import logging

from django.utils import timezone

from apps.rooms.models import Room

from .models import CardLockInboundEvent, DoorLock, LockStatus

logger = logging.getLogger(__name__)


def sync_door_lock_from_cardlock_event(ev: CardLockInboundEvent) -> None:
    if ev.source_table == "CardInfo":
        _sync_from_cardinfo_event(ev)
        return

    if ev.source_table != "RoomInfo":
        return

    serial = f"cardlock-{ev.source_key}"

    if ev.event_type == "room_deleted":
        for lock in DoorLock.objects.filter(lock_serial_number=serial):
            lock.status = LockStatus.INACTIVE
            lock.last_accessed = timezone.now()
            lock.save(update_fields=["status", "last_accessed"])
        return

    if ev.event_type not in (
        "room_snapshot",
        "room_status_changed",
        "room_updated",
    ):
        return

    data = ev.data if isinstance(ev.data, dict) else {}
    room_no = data.get("RoomNo")
    if room_no is None:
        return
    room_no_str = str(room_no).strip()
    if not room_no_str:
        return

    room = Room.objects.filter(room_number__iexact=room_no_str).first()
    if not room:
        logger.warning(
            "CardLock RoomInfo: no Stayline room for RoomNo=%r (inbound id=%s). Create the room in Stayline first.",
            room_no_str,
            ev.pk,
        )
        return

    offline = bool(data.get("OffLine"))
    status = LockStatus.INACTIVE if offline else LockStatus.ACTIVE
    now = timezone.now()
    room_st = str(data.get("Status") or "").strip()[:64]

    DoorLock.objects.update_or_create(
        room=room,
        defaults={
            "lock_serial_number": serial,
            "status": status,
            "last_accessed": now,
            **({"room_status_mdb": room_st} if room_st else {}),
        },
    )


def _sync_from_cardinfo_event(ev: CardLockInboundEvent) -> None:
    """Apply CardInfo snapshot rows to ``DoorLock`` when HTTP ingest is used (website_sync)."""
    data = ev.data if isinstance(ev.data, dict) else {}
    raw_room = data.get("BldRoomNo")
    if raw_room is None:
        return
    s = " ".join(str(raw_room).split()).strip()
    if not s or any(x in s.lower() for x in ("master card", "system card", "clock setting")):
        return

    room = Room.objects.filter(room_number__iexact=s).first()
    if not room and "-" in s:
        suf = s.split("-")[-1].strip()
        if suf:
            room = Room.objects.filter(room_number__iexact=suf).first()
    if not room:
        digits = "".join(ch for ch in s if ch.isdigit())
        if digits:
            room = Room.objects.filter(room_number__iexact=digits).first()
    if not room:
        logger.warning(
            "CardLock CardInfo: no Stayline room for BldRoomNo=%r (inbound id=%s)",
            s,
            ev.pk,
        )
        return

    card_data = str(data.get("CardData") or "").strip()
    if not card_data:
        return
    holder = " ".join(str(data.get("Holder") or "").split())[:255]
    st = str(data.get("Status") or "").strip()[:100]

    n = DoorLock.objects.filter(room=room).update(
        card_id=card_data[:255],
        card_holder=holder,
        mdb_card_status=st,
    )
    if not n:
        logger.debug(
            "CardLock CardInfo: no DoorLock row for room %s yet (run RoomInfo sync first)",
            room.room_number,
        )
