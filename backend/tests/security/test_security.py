"""Security tests."""
import pytest
from rest_framework import status
from apps.accounts.factories import UserFactory
from apps.bookings.factories import BookingFactory
from apps.rooms.factories import RoomFactory


@pytest.mark.django_db
@pytest.mark.security
class TestAuthBypass:
    def test_protected_endpoint_without_token(self, api_client):
        resp = api_client.get("/api/bookings/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_protected_endpoint_with_invalid_token(self, api_client):
        api_client.credentials(HTTP_AUTHORIZATION="Bearer invalid.jwt.token")
        resp = api_client.get("/api/bookings/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_other_users_booking_not_visible(self, api_client, user_factory):
        other_user = user_factory()
        booking = BookingFactory(user=other_user)
        me = user_factory()
        from rest_framework_simplejwt.tokens import RefreshToken
        token = RefreshToken.for_user(me).access_token
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        resp = api_client.get(f"/api/bookings/{booking.uuid}/")
        assert resp.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.django_db
@pytest.mark.security
class TestSQLInjection:
    """Django ORM should escape; these should not raise or return wrong data."""

    def test_room_search_sql_safe(self, api_client):
        RoomFactory(room_number="101")
        resp = api_client.get("/api/rooms/", {"search": "101'; DROP TABLE rooms_room; --"})
        assert resp.status_code == status.HTTP_200_OK
        # No exception; search is parameterized
        data = resp.json()
        assert "results" in data or "data" in data or isinstance(data, list)


@pytest.mark.django_db
@pytest.mark.security
class TestPermissionChecks:
    def test_customer_cannot_access_admin_stats(self, authenticated_client):
        resp = authenticated_client.get("/api/admin/stats/")
        assert resp.status_code == status.HTTP_403_FORBIDDEN

    def test_admin_can_access_admin_stats(self, admin_client):
        resp = admin_client.get("/api/admin/stats/")
        assert resp.status_code == status.HTTP_200_OK
