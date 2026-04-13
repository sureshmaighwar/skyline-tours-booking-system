"""Serializer tests for bookings app."""
import pytest
from django.utils import timezone
from datetime import timedelta

from apps.bookings.serializers import (
    ReservationSerializer,
    ReservationCreateSerializer,
    ReviewSerializer,
)
from apps.bookings.factories import BookingFactory


@pytest.mark.django_db
class TestReservationSerializer:
    def test_round_trip_read(self):
        r = BookingFactory()
        ser = ReservationSerializer(r)
        assert ser.data["id"] == r.pk
        assert ser.data["room_id"] == r.room_id


@pytest.mark.django_db
class TestReservationCreateSerializer:
    def test_requires_room(self):
        ser = ReservationCreateSerializer(
            data={
                "check_in": timezone.now().date(),
                "check_out": timezone.now().date() + timedelta(days=2),
            },
            context={"request": None},
        )
        assert not ser.is_valid()


@pytest.mark.django_db
class TestReviewSerializer:
    def test_read_shape(self):
        from apps.bookings.factories import ReviewFactory

        rev = ReviewFactory(rating=4)
        ser = ReviewSerializer(rev)
        assert ser.data["rating"] == 4
