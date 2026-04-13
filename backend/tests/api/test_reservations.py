"""API tests: /api/reservations/ (aggregated)."""
import pytest
from unittest.mock import patch
from datetime import timedelta
from django.utils import timezone
from rest_framework import status

from apps.bookings.factories import BookingFactory
from apps.rooms.factories import RoomFactory


@pytest.mark.django_db
@pytest.mark.api
class TestReservationAPI:
    def test_list_authenticated(self, authenticated_client):
        BookingFactory(user=authenticated_client.user)
        r = authenticated_client.get("/api/reservations/")
        assert r.status_code == status.HTTP_200_OK

    def test_retrieve_own(self, authenticated_client):
        res = BookingFactory(user=authenticated_client.user)
        r = authenticated_client.get(f"/api/reservations/{res.pk}/")
        assert r.status_code == status.HTTP_200_OK

    def test_create(self, authenticated_client):
        room = RoomFactory(status="available")
        check_in = timezone.now().date() + timedelta(days=3)
        check_out = check_in + timedelta(days=2)
        with patch("apps.emails.tasks.send_booking_confirmation") as m:
            m.delay = lambda *a, **k: None
            with patch("apps.bookings.signals_ws.send_new_booking_notification"):
                r = authenticated_client.post(
                    "/api/reservations/",
                    {
                        "room": room.pk,
                        "check_in": check_in.isoformat(),
                        "check_out": check_out.isoformat(),
                        "guest_count": 1,
                    },
                    format="json",
                )
        assert r.status_code in (status.HTTP_200_OK, status.HTTP_201_CREATED)
