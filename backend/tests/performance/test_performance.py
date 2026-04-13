"""Performance tests: query count and response time."""
import time

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.bookings.factories import BookingFactory
from apps.rooms.factories import RoomFactory


@pytest.mark.django_db
@pytest.mark.performance
class TestQueryCount:
    def test_room_list_queries(self, api_client):
        RoomFactory.create_batch(3)
        with CaptureQueriesContext(connection) as ctx:
            api_client.get("/api/rooms/")
        assert len(ctx.captured_queries) < 25

    def test_reservation_list_queries(self, authenticated_client):
        user = authenticated_client.user
        BookingFactory.create_batch(2, user=user)
        with CaptureQueriesContext(connection) as ctx:
            authenticated_client.get("/api/reservations/")
        assert len(ctx.captured_queries) < 30


@pytest.mark.django_db
@pytest.mark.performance
class TestApiLatency:
    """Smoke check: list endpoints should respond within 500ms in test SQLite."""

    def test_health_fast(self, api_client):
        t0 = time.perf_counter()
        resp = api_client.get("/api/health/")
        elapsed_ms = (time.perf_counter() - t0) * 1000
        assert resp.status_code == 200
        assert elapsed_ms < 500

    def test_room_list_fast(self, api_client):
        RoomFactory.create_batch(2)
        t0 = time.perf_counter()
        resp = api_client.get("/api/rooms/")
        elapsed_ms = (time.perf_counter() - t0) * 1000
        assert resp.status_code == 200
        assert elapsed_ms < 500
