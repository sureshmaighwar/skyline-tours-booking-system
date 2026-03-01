"""Unit tests for bookings models."""
import pytest
from datetime import timedelta
from django.utils import timezone
from apps.bookings.models import Booking, BookingHold, Review
from apps.bookings.models import PaymentStatus, BookingStatus
from apps.bookings.factories import BookingFactory, BookingHoldFactory, ReviewFactory


@pytest.mark.django_db
class TestBooking:
    def test_create(self):
        b = BookingFactory()
        assert b.pk is not None
        assert b.uuid is not None
        assert b.booking_reference
        assert b.booking_reference.startswith("SKY-")
        assert b.payment_status == PaymentStatus.PENDING
        assert b.booking_status == BookingStatus.CONFIRMED

    def test_str(self):
        b = BookingFactory()
        assert b.booking_reference in str(b)

    def test_save_generates_reference_if_missing(self):
        from apps.accounts.factories import UserFactory
        from apps.rooms.factories import RoomFactory
        user = UserFactory()
        room = RoomFactory()
        b = Booking(
            user=user,
            room=room,
            check_in_date=timezone.now().date() + timedelta(days=1),
            check_out_date=timezone.now().date() + timedelta(days=3),
            total_price=200,
        )
        b.save()
        assert b.booking_reference is not None
        assert b.booking_reference.startswith("SKY-")


@pytest.mark.django_db
class TestBookingHold:
    def test_create(self):
        h = BookingHoldFactory()
        assert h.pk is not None
        assert h.is_active is True

    def test_is_expired(self):
        h = BookingHoldFactory(expires_at=timezone.now() - timedelta(minutes=1))
        assert h.is_expired is True
        h2 = BookingHoldFactory(expires_at=timezone.now() + timedelta(minutes=10))
        assert h2.is_expired is False


@pytest.mark.django_db
class TestReview:
    def test_create(self):
        r = ReviewFactory(rating=4)
        assert r.pk is not None
        assert r.booking_id is not None
        assert r.rating == 4
        assert "5" in str(r) or "4" in str(r)
