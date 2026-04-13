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

    DoorLock.objects.update_or_create(
        room=room,
        defaults={
            "lock_serial_number": serial,
            "status": status,
            "last_accessed": now,
        },
    )
