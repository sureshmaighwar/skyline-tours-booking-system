"""Unit tests for rooms models."""
import pytest
from datetime import timedelta
from django.utils import timezone
from apps.rooms.models import Room, RoomType, Amenity, RoomStatus
from apps.rooms.factories import RoomFactory, RoomTypeFactory, AmenityFactory
from apps.bookings.models import Booking


@pytest.mark.django_db
class TestRoomType:
    def test_create(self):
        rt = RoomTypeFactory(code="double", name="Double Room")
        assert rt.pk is not None
        assert str(rt) == "Double Room"


@pytest.mark.django_db
class TestAmenity:
    def test_create(self):
        a = AmenityFactory(code="wifi", name="WiFi")
        assert a.pk is not None
        assert str(a) == "WiFi"


@pytest.mark.django_db
class TestRoom:
    def test_create(self):
        room = RoomFactory(room_number="101")
        assert room.pk is not None
        assert room.uuid is not None
        assert room.room_number == "101"
        assert room.status == RoomStatus.AVAILABLE
        assert str(room) == "Room 101"

    def test_is_available_for_no_bookings(self):
        room = RoomFactory(status=RoomStatus.AVAILABLE)
        check_in = timezone.now().date() + timedelta(days=1)
        check_out = check_in + timedelta(days=2)
        assert room.is_available_for(check_in, check_out) is True

    def test_is_available_for_maintenance(self):
        room = RoomFactory(status=RoomStatus.MAINTENANCE)
        check_in = timezone.now().date() + timedelta(days=1)
        check_out = check_in + timedelta(days=2)
        assert room.is_available_for(check_in, check_out) is False

    def test_is_available_for_overlapping_booking(self):
        room = RoomFactory(status=RoomStatus.AVAILABLE)
        check_in = timezone.now().date() + timedelta(days=5)
        check_out = check_in + timedelta(days=2)
        Booking.objects.create(
            room=room,
            check_in_date=check_in,
            check_out_date=check_out,
            total_price=100,
            booking_reference="SKY-OVERLAP-001",
            booking_status=Booking.BookingStatus.CONFIRMED,
        )
        assert room.is_available_for(check_in, check_out) is False
