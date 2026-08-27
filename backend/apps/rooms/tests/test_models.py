"""Unit tests for rooms models."""
import pytest
from datetime import timedelta
from django.utils import timezone

from apps.rooms.factories import (
    AmenityFactory,
    RoomFactory,
    RoomStatusFactory,
    RoomTypeFactory,
)
from apps.bookings.models import Reservation


@pytest.mark.django_db
class TestRoomType:
    def test_create(self):
        rt = RoomTypeFactory(type="Deluxe Suite")
        assert rt.pk is not None
        assert "Deluxe" in str(rt)


@pytest.mark.django_db
class TestAmenity:
    def test_create(self):
        a = AmenityFactory(name="WiFi")
        assert a.pk is not None
        assert str(a) == "WiFi"


@pytest.mark.django_db
class TestRoom:
    def test_create(self):
        room = RoomFactory(room_number="101")
        assert room.pk is not None
        assert room.room_number == "101"
        assert room.status == "Available"
        assert "101" in str(room)

    def test_is_available_for_no_bookings(self):
        room = RoomFactory(room_status=RoomStatusFactory(status="Available"))
        check_in = timezone.now().date() + timedelta(days=1)
        check_out = check_in + timedelta(days=2)
        assert room.is_available_for(check_in, check_out) is True

    def test_is_available_for_maintenance(self):
        room = RoomFactory(room_status=RoomStatusFactory(status="Maintenance"))
        check_in = timezone.now().date() + timedelta(days=1)
        check_out = check_in + timedelta(days=2)
        assert room.is_available_for(check_in, check_out) is False

    def test_is_available_for_overlapping_reservation(self):
        room = RoomFactory(room_status=RoomStatusFactory(status="Available"))
        check_in = timezone.now().date() + timedelta(days=5)
        check_out = check_in + timedelta(days=2)
        Reservation.objects.create(
            room=room,
            check_in=check_in,
            check_out=check_out,
            total_payment=100,
            actually_paid=0,
            confirmed=True,
            canceled=False,
        )
        assert room.is_available_for(check_in, check_out) is False
