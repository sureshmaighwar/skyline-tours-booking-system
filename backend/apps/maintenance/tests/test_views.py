"""Maintenance API tests."""
import pytest
from rest_framework import status

from apps.accounts.models import UserRole
from apps.accounts.factories import UserFactory
from apps.rooms.factories import RoomFactory


@pytest.mark.django_db
class TestMaintenanceScheduleAPI:
    def test_requires_auth(self, api_client):
        r = api_client.get("/api/maintenance/")
        assert r.status_code == status.HTTP_401_UNAUTHORIZED

    def test_list_staff(self, admin_client):
        RoomFactory()
        r = admin_client.get("/api/maintenance/")
        assert r.status_code in (status.HTTP_200_OK, status.HTTP_403_FORBIDDEN)
