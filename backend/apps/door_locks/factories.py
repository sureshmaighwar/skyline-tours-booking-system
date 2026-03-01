"""
Factory Boy factories for door_locks app.
"""
import factory
from apps.door_locks.models import DoorLock, LockStatus
from apps.rooms.factories import RoomFactory


class DoorLockFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = DoorLock

    room = factory.SubFactory(RoomFactory)
    lock_serial_number = factory.Sequence(lambda n: f"LOCK-{n:06d}")
    status = LockStatus.ACTIVE
    battery_level = 100
    firmware_version = "1.0"
    is_locked = True
