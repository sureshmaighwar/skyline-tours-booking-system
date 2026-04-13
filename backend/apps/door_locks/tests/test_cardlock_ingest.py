"""CardLock website_sync ingest + admin listing."""
import pytest
from django.test import override_settings
from rest_framework import status

from apps.accounts.models import UserRole
from apps.accounts.factories import UserFactory
from apps.door_locks.models import CardLockInboundEvent, DoorLock, LockStatus
from apps.rooms.factories import RoomFactory


@pytest.mark.django_db
class TestCardLockIngest:
    @override_settings(CARDLOCK_INGEST_SECRET="")
    def test_ingest_not_configured(self, api_client):
        r = api_client.post(
            "/api/integrations/cardlock/events/",
            {"hotel_id": "h", "device_id": "d", "source_table": "GuestInfo", "source_key": "1", "event_type": "upsert"},
            format="json",
        )
        assert r.status_code == status.HTTP_503_SERVICE_UNAVAILABLE

    @override_settings(CARDLOCK_INGEST_SECRET="secret-token")
    def test_ingest_unauthorized(self, api_client):
        r = api_client.post(
            "/api/integrations/cardlock/events/",
            {"hotel_id": "h", "device_id": "d", "source_table": "GuestInfo", "source_key": "1", "event_type": "upsert"},
            format="json",
        )
        assert r.status_code == status.HTTP_401_UNAUTHORIZED

    @override_settings(CARDLOCK_INGEST_SECRET="secret-token")
    def test_ingest_ok_bearer(self, api_client):
        api_client.credentials(HTTP_AUTHORIZATION="Bearer secret-token")
        r = api_client.post(
            "/api/integrations/cardlock/events/",
            {
                "hotel_id": "H1",
                "device_id": "PC1",
                "source": "cardlock",
                "source_table": "GuestInfo",
                "source_key": "k1",
                "event_type": "upsert",
                "event_time": "2026-01-15T12:00:00Z",
                "data": {"name": "Guest"},
            },
            format="json",
        )
        assert r.status_code == status.HTTP_201_CREATED
        body = r.json()
        assert body.get("success") is True
        assert CardLockInboundEvent.objects.count() == 1

    @override_settings(CARDLOCK_INGEST_SECRET="secret-token")
    def test_ingest_ok_header_key(self, api_client):
        api_client.credentials(HTTP_X_CARDLOCK_INGEST_KEY="secret-token")
        r = api_client.post(
            "/api/integrations/cardlock/events/",
            {
                "hotel_id": "H1",
                "device_id": "PC1",
                "source_table": "RoomInfo",
                "source_key": "101",
                "event_type": "upsert",
            },
            format="json",
        )
        assert r.status_code == status.HTTP_201_CREATED

    @override_settings(CARDLOCK_INGEST_SECRET="secret-token")
    def test_roominfo_upserts_door_lock_when_room_exists(self, api_client):
        room = RoomFactory(room_number="205")
        api_client.credentials(HTTP_AUTHORIZATION="Bearer secret-token")
        r = api_client.post(
            "/api/integrations/cardlock/events/",
            {
                "hotel_id": "H1",
                "device_id": "PC1",
                "source": "cardlock",
                "source_table": "RoomInfo",
                "source_key": "1-3-205",
                "event_type": "room_snapshot",
                "data": {
                    "BldNo": 1,
                    "FlrNo": 3,
                    "RomID": 205,
                    "RoomNo": "205",
                    "Status": 1,
                    "OffLine": False,
                },
            },
            format="json",
        )
        assert r.status_code == status.HTTP_201_CREATED
        assert DoorLock.objects.filter(room=room, lock_serial_number="cardlock-1-3-205").exists()
        lock = DoorLock.objects.get(room=room)
        assert lock.status == LockStatus.ACTIVE


@pytest.mark.django_db
class TestAdminCardLockSyncList:
    def test_list_requires_manager(self, api_client):
        user = UserFactory(role=UserRole.RECEPTIONIST, is_staff=True)
        from rest_framework_simplejwt.tokens import RefreshToken

        refresh = RefreshToken.for_user(user)
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")
        r = api_client.get("/api/admin/cardlock-sync-events/")
        assert r.status_code == status.HTTP_403_FORBIDDEN

    def test_list_ok_manager(self, admin_client):
        CardLockInboundEvent.objects.create(
            hotel_id="H",
            device_id="D",
            source="s",
            source_table="GuestInfo",
            source_key="1",
            event_type="upsert",
            data={},
        )
        r = admin_client.get("/api/admin/cardlock-sync-events/")
        assert r.status_code == status.HTTP_200_OK
        body = r.json()
        assert body.get("success") is True
        data = body.get("data") or {}
        assert len(data.get("results") or []) >= 1
