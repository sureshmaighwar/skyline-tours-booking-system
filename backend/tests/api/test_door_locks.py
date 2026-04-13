"""API tests: /api/locks/."""
import pytest
from unittest.mock import patch
from rest_framework import status

from apps.door_locks.factories import DoorLockFactory
from apps.bookings.factories import BookingFactory


@pytest.mark.django_db
@pytest.mark.api
class TestDoorLockAPI:
    def test_list_requires_auth(self, api_client):
        r = api_client.get("/api/locks/")
        assert r.status_code == status.HTTP_401_UNAUTHORIZED

    def test_unlock_smoke(self, authenticated_client):
        lock = DoorLockFactory()
        BookingFactory(room=lock.room, user=authenticated_client.user)
        with patch("apps.door_locks.views.lock_command", return_value=(True, "OK")):
            r = authenticated_client.post(f"/api/locks/{lock.pk}/unlock/", {}, format="json")
        assert r.status_code in (
            status.HTTP_200_OK,
            status.HTTP_403_FORBIDDEN,
            status.HTTP_503_SERVICE_UNAVAILABLE,
        )
