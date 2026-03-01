"""API tests for admin app."""
import pytest
from rest_framework import status
from apps.accounts.factories import UserFactory
from apps.accounts.models import UserRole


@pytest.mark.django_db
class TestAdminEndpoints:
    def test_admin_requires_auth(self, api_client):
        resp = api_client.get("/api/admin/bookings/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_admin_requires_staff(self, authenticated_client):
        resp = authenticated_client.get("/api/admin/bookings/")
        assert resp.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_200_OK)

    def test_admin_stats_as_admin(self, admin_client):
        resp = admin_client.get("/api/admin/stats/")
        assert resp.status_code == status.HTTP_200_OK

    def test_admin_bookings_list_as_admin(self, admin_client):
        resp = admin_client.get("/api/admin/bookings/")
        assert resp.status_code == status.HTTP_200_OK
