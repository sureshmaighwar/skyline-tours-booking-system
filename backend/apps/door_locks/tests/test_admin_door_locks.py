"""Admin door lock API: /api/admin/door-locks/."""
import pytest
from unittest.mock import patch
from rest_framework import status

from apps.accounts.models import UserRole
from apps.accounts.factories import UserFactory
from apps.door_locks.factories import DoorLockFactory


@pytest.mark.django_db
class TestAdminDoorLocksApi:
    def test_list_requires_auth(self, api_client):
        r = api_client.get("/api/admin/door-locks/")
        assert r.status_code == status.HTTP_401_UNAUTHORIZED

    def test_list_forbidden_receptionist(self, api_client):
        user = UserFactory(role=UserRole.RECEPTIONIST, is_staff=True)
        from rest_framework_simplejwt.tokens import RefreshToken

        refresh = RefreshToken.for_user(user)
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")
        r = api_client.get("/api/admin/door-locks/")
        assert r.status_code == status.HTTP_403_FORBIDDEN

    def test_list_ok_manager(self, admin_client):
        DoorLockFactory()
        r = admin_client.get("/api/admin/door-locks/")
        assert r.status_code == status.HTTP_200_OK
        body = r.json()
        assert body.get("success") is True
        data = body.get("data") or {}
        assert "results" in data

    def test_stats_ok(self, admin_client):
        r = admin_client.get("/api/admin/door-locks/stats/")
        assert r.status_code == status.HTTP_200_OK
        body = r.json()
        d = body.get("data") or {}
        assert "total_locks" in d
        assert "access_today" in d
        assert "sync_events_today" in d

    def test_unlock_rate_limited(self, admin_client):
        lock = DoorLockFactory()
        last = None
        with patch("apps.door_locks.admin_views.lock_command", return_value=(True, "OK")):
            for _ in range(11):
                last = admin_client.post(f"/api/admin/door-locks/{lock.pk}/unlock/", {}, format="json")
        assert last is not None
        assert last.status_code == status.HTTP_429_TOO_MANY_REQUESTS
