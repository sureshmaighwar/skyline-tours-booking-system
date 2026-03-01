"""Unit tests for door_locks models."""
import pytest
from apps.door_locks.models import DoorLock, AccessLog, AccessMethod, LockStatus
from apps.door_locks.factories import DoorLockFactory


@pytest.mark.django_db
class TestDoorLock:
    def test_create(self):
        lock = DoorLockFactory(lock_serial_number="LOCK-000001")
        assert lock.pk is not None
        assert lock.uuid is not None
        assert lock.status == LockStatus.ACTIVE
        assert str(lock) == "Lock LOCK-000001"

    def test_card_id_encryption_roundtrip(self):
        lock = DoorLockFactory()
        lock.card_id = "CARD-123"
        lock.save()
        lock.refresh_from_db()
        assert lock.card_id == "CARD-123"

    def test_access_code_encryption_roundtrip(self):
        lock = DoorLockFactory()
        lock.access_code = "1234"
        lock.save()
        lock.refresh_from_db()
        assert lock.access_code == "1234"


@pytest.mark.django_db
class TestAccessLog:
    def test_create(self):
        lock = DoorLockFactory()
        log = AccessLog.objects.create(
            lock=lock,
            access_method=AccessMethod.REMOTE,
            success=True,
        )
        assert log.pk is not None
        assert "OK" in str(log) or "REMOTE" in str(log)
