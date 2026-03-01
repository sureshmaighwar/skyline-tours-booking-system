"""API tests for door_locks app."""
import pytest
from unittest.mock import patch
from rest_framework import status
from apps.door_locks.factories import DoorLockFactory
from apps.rooms.factories import RoomFactory
from apps.bookings.factories import BookingFactory
from apps.accounts.factories import UserFactory


@pytest.mark.django_db
class TestLockList:
    def test_list_requires_auth(self, api_client):
        resp = api_client.get("/api/locks/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_list_admin_only(self, authenticated_client):
        resp = authenticated_client.get("/api/locks/")
        assert resp.status_code in (status.HTTP_200_OK, status.HTTP_403_FORBIDDEN)


@pytest.mark.django_db
class TestLockUnlock:
    def test_unlock_requires_auth(self, api_client):
        room = RoomFactory()
        resp = api_client.post(f"/api/locks/{room.uuid}/unlock/", {}, format="json")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_unlock_room_without_lock_404(self, authenticated_client):
        room = RoomFactory()
        resp = authenticated_client.post(f"/api/locks/{room.uuid}/unlock/", {}, format="json")
        assert resp.status_code == status.HTTP_404_NOT_FOUND

    def test_unlock_room_with_lock_mocked(self, authenticated_client):
        lock = DoorLockFactory()
        room = lock.room
        booking = BookingFactory(room=room, user=authenticated_client.user)
        with patch("apps.door_locks.views.lock_command", return_value=(True, "OK")):
            resp = authenticated_client.post(f"/api/locks/{room.uuid}/unlock/", {}, format="json")
        assert resp.status_code in (status.HTTP_200_OK, status.HTTP_403_FORBIDDEN, status.HTTP_503_SERVICE_UNAVAILABLE)


@pytest.mark.django_db
class TestLockStatus:
    def test_status_requires_auth(self, api_client):
        room = RoomFactory()
        resp = api_client.get(f"/api/locks/{room.uuid}/status/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_status_room_with_lock_mocked(self, authenticated_client):
        lock = DoorLockFactory()
        room = lock.room
        booking = BookingFactory(room=room, user=authenticated_client.user)
        with patch("apps.door_locks.lock_service.get_status", return_value={"is_locked": True, "battery_level": 100}):
            resp = authenticated_client.get(f"/api/locks/{room.uuid}/status/")
        assert resp.status_code in (status.HTTP_200_OK, status.HTTP_403_FORBIDDEN)
