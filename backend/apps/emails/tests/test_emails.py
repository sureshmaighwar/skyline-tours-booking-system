"""
Tests for email templates and service (no real sending).
"""
import pytest
from django.contrib.auth import get_user_model
from django.template.loader import render_to_string

from apps.bookings.models import Booking, BookingStatus, PaymentStatus
from apps.rooms.models import Room, RoomType
from apps.emails.services import (
    send_welcome_email,
    send_booking_confirmation,
    send_payment_receipt,
    send_booking_reminder,
    send_checkout_thankyou,
    send_password_reset,
    send_booking_cancellation,
    _render_template,
)

User = get_user_model()


@pytest.mark.django_db
class TestEmailTemplates:
    """Test that templates render without error."""

    def test_welcome_email_html(self):
        html, _ = _render_template("welcome_email.html", {"user_name": "Jane", "user_email": "jane@example.com"})
        assert "Welcome" in html
        assert "Jane" in html

    def test_booking_confirmation_html(self):
        html, _ = _render_template(
            "booking_confirmation.html",
            {
                "user_name": "Guest",
                "booking_reference": "SKY-001",
                "room_number": "101",
                "room_type": "Double",
                "check_in_date": "2025-03-01",
                "check_out_date": "2025-03-03",
                "total_price": "299.00",
                "guest_count": 2,
                "nights": 2,
            },
        )
        assert "SKY-001" in html
        assert "101" in html
        assert "299.00" in html

    def test_password_reset_html(self):
        html, _ = _render_template(
            "password_reset.html",
            {"user_name": "User", "reset_link": "https://app.example.com/reset?token=abc"},
        )
        assert "Reset" in html
        assert "https://app.example.com/reset" in html

    def test_booking_cancellation_html(self):
        html, _ = _render_template(
            "booking_cancellation.html",
            {
                "user_name": "Guest",
                "booking_reference": "SKY-002",
                "room_number": "102",
                "check_in_date": "2025-03-01",
                "check_out_date": "2025-03-03",
                "refund_amount": "150.00",
            },
        )
        assert "Cancelled" in html
        assert "150.00" in html


@pytest.mark.django_db
class TestEmailService:
    """Test service functions (with fail_silently / console backend)."""

    def test_send_welcome_email(self):
        user = User.objects.create_user(
            username="testem",
            email="testem@example.com",
            password="testpass123!",
        )
        result = send_welcome_email(user)
        assert result is True

    def test_send_booking_confirmation_no_email(self):
        room_type = RoomType.objects.create(code="double", name="Double")
        room = Room.objects.create(
            room_number="999",
            room_type=room_type,
            price_per_night=100,
            status="available",
        )
        booking = Booking.objects.create(
            room=room,
            check_in_date="2025-03-01",
            check_out_date="2025-03-03",
            total_price=200,
            booking_reference="SKY-TEST-001",
            guest_email="",  # no email
        )
        result = send_booking_confirmation(booking)
        assert result is False

    def test_send_booking_confirmation_with_email(self):
        room_type = RoomType.objects.create(code="double", name="Double")
        room = Room.objects.create(
            room_number="998",
            room_type=room_type,
            price_per_night=100,
            status="available",
        )
        booking = Booking.objects.create(
            room=room,
            check_in_date="2025-03-01",
            check_out_date="2025-03-03",
            total_price=200,
            booking_reference="SKY-TEST-002",
            guest_email="guest@example.com",
        )
        result = send_booking_confirmation(booking)
        assert result is True

    def test_send_password_reset(self):
        user = User.objects.create_user(
            username="resetuser",
            email="reset@example.com",
            password="testpass123!",
        )
        result = send_password_reset(user, "https://app.example.com/reset?token=xyz")
        assert result is True
