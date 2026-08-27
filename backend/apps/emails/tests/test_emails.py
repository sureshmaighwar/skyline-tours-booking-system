"""
Tests for email templates and service (no real sending).
"""
from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.template.loader import render_to_string

from apps.bookings.models import Booking
from apps.rooms.factories import RoomFactory, RoomTypeFactory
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

    def test_contact_acknowledgment_html(self):
        html, _ = _render_template(
            "contact_acknowledgment.html",
            {"name": "Ahmed", "subject": "General inquiry"},
        )
        assert "Ahmed" in html
        assert "General inquiry" in html
        assert "received" in html.lower()

    def test_booking_updated_html(self):
        html, _ = _render_template(
            "booking_updated.html",
            {
                "user_name": "Sam",
                "booking_reference": "RES-00000001",
                "room_number": "12",
                "room_type": "Deluxe",
                "check_in_date": "2025-06-01",
                "check_out_date": "2025-06-04",
                "nights": 3,
                "guest_count": 2,
                "total_price": "450.00",
                "payment_status": "Paid",
                "confirmed": True,
                "change_summary": "Dates adjusted by our team.",
            },
        )
        assert "RES-00000001" in html
        assert "updated" in html.lower()

    def test_booking_confirmed_html(self):
        html, _ = _render_template(
            "booking_confirmed.html",
            {
                "user_name": "Sam",
                "booking_reference": "RES-00000002",
                "room_number": "5",
                "check_in_date": "2025-07-01",
                "check_out_date": "2025-07-03",
                "guest_count": 1,
                "nights": 2,
                "total_price": "200.00",
                "payment_status": "Pending",
            },
        )
        assert "confirmed" in html.lower()
        assert "RES-00000002" in html

    def test_email_verification_html(self):
        html, _ = _render_template(
            "email_verification.html",
            {"user_name": "Pat", "verify_url": "https://app.example.com/verify?token=abc"},
        )
        assert "verify" in html.lower()
        assert "https://app.example.com/verify?token=abc" in html

    def test_internal_room_catalog_html(self):
        html, _ = _render_template(
            "internal_room_catalog.html",
            {
                "event": "created",
                "room_number": "101",
                "room_name": "Nile View",
                "room_type": "Suite",
                "floor_number": 3,
                "rate": "120.00",
                "frontend_url": "https://app.example.com",
                "change_summary": "",
            },
        )
        assert "101" in html
        assert "created" in html.lower()

    def test_product_announcement_html(self):
        html, _ = _render_template(
            "product_announcement.html",
            {
                "email_headline": "Scheduled maintenance",
                "body_text": "We will upgrade our systems on Sunday 02:00–04:00 UTC.",
            },
        )
        assert "maintenance" in html.lower()
        assert "Sunday" in html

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
        room = RoomFactory(
            room_number="999",
            room_type=RoomTypeFactory(type="Double email test no addr"),
        )
        booking = Booking.objects.create(
            room=room,
            check_in=date(2025, 3, 1),
            check_out=date(2025, 3, 3),
            total_payment=Decimal("200.00"),
        )
        booking.guest_email = ""
        result = send_booking_confirmation(booking)
        assert result is False

    def test_send_booking_confirmation_with_email(self):
        room = RoomFactory(
            room_number="998",
            room_type=RoomTypeFactory(type="Double email test with addr"),
        )
        booking = Booking.objects.create(
            room=room,
            check_in=date(2025, 3, 1),
            check_out=date(2025, 3, 3),
            total_payment=Decimal("200.00"),
        )
        booking.guest_email = "guest@example.com"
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

    def test_password_reset_booking_import_template_renders(self):
        html, text = _render_template(
            "password_reset.html",
            {
                "user_name": "Jane",
                "reset_link": "https://app.example.com/reset?token=abc",
                "is_booking_com_import": True,
            },
        )
        assert "Booking.com import" in html
        assert "Set your password" in html or "set a password" in html.lower()
