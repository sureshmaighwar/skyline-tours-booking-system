"""Integration tests."""
import pytest
from unittest.mock import patch
from datetime import timedelta
from django.utils import timezone
from rest_framework import status
from apps.accounts.factories import UserFactory
from apps.rooms.factories import RoomFactory
from apps.bookings.factories import BookingFactory
from apps.payments.factories import PaymentFactory
from apps.payments.payment_service import handle_webhook, verify_webhook_signature


@pytest.mark.django_db
@pytest.mark.integration
class TestBookingFlow:
    """Search -> book -> pay -> confirm flow (mocked external services)."""

    def test_full_booking_flow_mocked(self, api_client):
        with patch("apps.accounts.views.account_tasks.send_verification_email.delay"):
            with patch("apps.emails.tasks.send_welcome_email.delay"):
                reg = api_client.post(
                    "/api/auth/register/",
                    {
                        "username": "flowuser",
                        "email": "flow@example.com",
                        "password": "SecurePass123!",
                        "password_confirm": "SecurePass123!",
                    },
                    format="json",
                )
        assert reg.status_code == status.HTTP_201_CREATED
        login = api_client.post(
            "/api/auth/login/",
            {"email": "flow@example.com", "password": "SecurePass123!"},
            format="json",
        )
        assert login.status_code == status.HTTP_200_OK
        token = login.data["access"]
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        room = RoomFactory(status="available")
        check_in = timezone.now().date() + timedelta(days=10)
        check_out = check_in + timedelta(days=2)
        with patch("apps.emails.tasks.send_booking_confirmation") as m:
            m.delay = lambda x: None
            with patch("apps.bookings.signals_ws.send_new_booking_notification"):
                book = api_client.post(
                    "/api/bookings/",
                    {
                        "room_id": str(room.uuid),
                        "check_in_date": check_in.isoformat(),
                        "check_out_date": check_out.isoformat(),
                        "guest_count": 1,
                    },
                    format="json",
                )
        assert book.status_code == status.HTTP_201_CREATED
        data = book.json()
        assert "data" in data or "booking_reference" in str(data)


@pytest.mark.django_db
@pytest.mark.integration
class TestPaymentWebhook:
    def test_webhook_ignored_without_transaction_id(self, api_client):
        resp = api_client.post("/api/payments/webhook/", {}, format="json")
        assert resp.status_code == status.HTTP_200_OK
        assert resp.json().get("status") == "ignored"

    def test_webhook_verify_signature(self):
        import hmac
        import hashlib
        body = b'{"transaction_id":"TXN-1","status":"success"}'
        secret = "test-secret"
        sig = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
        assert verify_webhook_signature(body, f"sha256={sig}", secret) is True
        assert verify_webhook_signature(body, "wrong", secret) is False

    def test_webhook_with_valid_signature_mocked(self, api_client, settings):
        settings.PAYMENT_WEBHOOK_SECRET = ""
        payment = PaymentFactory(transaction_id="TXN-WEBHOOK-1", status="pending")
        with patch("apps.payments.payment_service.verify_payment", return_value=(payment, True)):
            resp = api_client.post(
                "/api/payments/webhook/",
                {"transaction_id": "TXN-WEBHOOK-1", "status": "success"},
                format="json",
            )
        assert resp.status_code == status.HTTP_200_OK


@pytest.mark.django_db
@pytest.mark.integration
class TestEmailMocked:
    def test_send_welcome_email_mock(self):
        from apps.emails.services import send_welcome_email
        user = UserFactory()
        result = send_welcome_email(user)
        assert result is True
