"""API tests for bookings app."""
import pytest
from unittest.mock import patch
from datetime import timedelta
from django.utils import timezone
from rest_framework import status
from apps.bookings.factories import BookingFactory
from apps.rooms.factories import RoomFactory


@pytest.mark.django_db
class TestBookingList:
    def test_list_requires_auth(self, api_client):
        resp = api_client.get("/api/bookings/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_list_own_bookings(self, authenticated_client):
        user = authenticated_client.user
        BookingFactory(user=user)
        resp = authenticated_client.get("/api/bookings/")
        assert resp.status_code == status.HTTP_200_OK
        data = resp.json()
        assert "data" in data or "results" in data or isinstance(data, list)

    def test_create_booking(self, authenticated_client):
        room = RoomFactory(status="available")
        check_in = timezone.now().date() + timedelta(days=5)
        check_out = check_in + timedelta(days=2)
        with patch("apps.emails.tasks.send_booking_confirmation") as m1:
            m1.delay = lambda x: None
            with patch("apps.bookings.signals_ws.send_new_booking_notification"):
                resp = authenticated_client.post(
                    "/api/bookings/",
                    {
                        "room_id": str(room.uuid),
                        "check_in_date": check_in.isoformat(),
                        "check_out_date": check_out.isoformat(),
                        "guest_count": 2,
                        "special_requests": "",
                    },
                    format="json",
                )
        assert resp.status_code in (status.HTTP_201_CREATED, status.HTTP_200_OK)
        if resp.status_code == 201:
            data = resp.json()
            assert "data" in data or "booking_reference" in str(data)
