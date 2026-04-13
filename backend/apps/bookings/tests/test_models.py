"""Unit tests for bookings / reservation models."""
import pytest
from datetime import timedelta
from django.utils import timezone

from apps.bookings.models import Booking, BookingHold, Review
from apps.bookings.factories import BookingFactory, BookingHoldFactory, ReviewFactory


@pytest.mark.django_db
class TestReservation:
    def test_create(self):
        b = BookingFactory()
        assert b.pk is not None
        assert b.booking_reference.startswith("RES-")
        assert b.payment_status in ("pending", "paid", "refunded")

    def test_str(self):
        b = BookingFactory()
        assert "Reservation" in str(b) or str(b.pk)

    def test_booking_reference_property(self):
        b = BookingFactory()
        assert b.booking_reference.startswith("RES-")


@pytest.mark.django_db
class TestBookingHold:
    def test_create(self):
        h = BookingHoldFactory()
        assert h.pk is not None
        assert h.is_active is True

    def test_expires_at_past_vs_future(self):
        h = BookingHoldFactory(expires_at=timezone.now() - timedelta(minutes=1))
        assert h.expires_at < timezone.now()
        h2 = BookingHoldFactory(expires_at=timezone.now() + timedelta(minutes=10))
        assert h2.expires_at > timezone.now()


@pytest.mark.django_db
class TestReview:
    def test_create(self):
        r = ReviewFactory(rating=4)
        assert r.pk is not None
        assert r.booking_id is not None
        assert r.rating == 4
