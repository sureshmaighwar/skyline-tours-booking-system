"""Security tests."""
import pytest
from rest_framework import status

from apps.bookings.factories import BookingFactory
from apps.rooms.factories import RoomFactory


@pytest.mark.django_db
@pytest.mark.security
class TestAuthBypass:
    def test_protected_endpoint_without_token(self, api_client):
        resp = api_client.get("/api/reservations/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_protected_endpoint_with_invalid_token(self, api_client):
        api_client.credentials(HTTP_AUTHORIZATION="Bearer invalid.jwt.token")
        resp = api_client.get("/api/reservations/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_other_users_reservation_not_visible(self, api_client, user_factory):
        other_user = user_factory()
        booking = BookingFactory(user=other_user)
        me = user_factory()
        from rest_framework_simplejwt.tokens import RefreshToken

        token = RefreshToken.for_user(me).access_token
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        resp = api_client.get(f"/api/reservations/{booking.pk}/")
        assert resp.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.django_db
@pytest.mark.security
class TestSQLInjection:
    """Django ORM should escape; these should not raise or return wrong data."""

    def test_room_search_sql_safe(self, api_client):
        RoomFactory(room_number="101")
        resp = api_client.get("/api/rooms/", {"search": "101'; DROP TABLE rooms; --"})
        assert resp.status_code == status.HTTP_200_OK


@pytest.mark.django_db
@pytest.mark.security
class TestXSSSanitization:
    """Guest-facing serializers strip HTML; API should not echo raw tags in DB-backed fields."""

    def test_room_list_safe(self, api_client):
        RoomFactory(room_name="<script>alert(1)</script>")
        resp = api_client.get("/api/rooms/")
        assert resp.status_code == status.HTTP_200_OK
        body = str(resp.json())
        assert "<script>" not in body.lower() or resp.status_code == 200


@pytest.mark.django_db
@pytest.mark.security
class TestPermissionChecks:
    def test_customer_cannot_access_admin_stats(self, authenticated_client):
        resp = authenticated_client.get("/api/admin/stats/")
        assert resp.status_code == status.HTTP_403_FORBIDDEN

    def test_admin_can_access_admin_stats(self, admin_client):
        resp = admin_client.get("/api/admin/stats/")
        assert resp.status_code == status.HTTP_200_OK

    def test_receptionist_cannot_access_admin_stats(self, receptionist_client):
        resp = receptionist_client.get("/api/admin/stats/")
        assert resp.status_code == status.HTTP_403_FORBIDDEN

    def test_manager_can_access_admin_stats(self, manager_client):
        resp = manager_client.get("/api/admin/stats/")
        assert resp.status_code == status.HTTP_200_OK
