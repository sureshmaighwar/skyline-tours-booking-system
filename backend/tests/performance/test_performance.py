"""Performance tests: query count and response time."""
import pytest
from django.test.utils import CaptureQueriesContext
from django.db import connection
from apps.rooms.factories import RoomFactory
from apps.bookings.factories import BookingFactory


@pytest.mark.django_db
class TestQueryCount:
    def test_room_list_queries(self, api_client):
        RoomFactory.create_batch(3)
        with CaptureQueriesContext(connection) as ctx:
            api_client.get("/api/rooms/")
        # List + pagination + select_related/prefetch_related should limit queries
        assert len(ctx.captured_queries) < 20

    def test_booking_list_queries(self, authenticated_client):
        user = authenticated_client.user
        BookingFactory.create_batch(2, user=user)
        with CaptureQueriesContext(connection) as ctx:
            authenticated_client.get("/api/bookings/")
        assert len(ctx.captured_queries) < 25
