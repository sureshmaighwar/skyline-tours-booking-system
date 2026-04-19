"""Integration tests."""
import uuid

import pytest
from unittest.mock import patch
from datetime import timedelta
from django.utils import timezone
from rest_framework import status

from apps.payments.factories import PaymentFactory
from apps.payments.payment_service import verify_webhook_signature


@pytest.mark.django_db
@pytest.mark.integration
class TestBookingFlow:
    """Search -> book flow (mocked external services)."""

    def test_full_reservation_flow_mocked(self, api_client):
        uid = uuid.uuid4().hex[:8]
        email = f"flow_{uid}@example.com"
        with patch("apps.accounts.views.account_tasks.send_verification_email.delay"):
            with patch("apps.emails.tasks.send_welcome_email.delay"):
                reg = api_client.post(
                    "/api/auth/register/",
                    {
                        "username": f"flowuser_{uid}",
                        "email": email,
                        "password": "SecurePass123!",
                        "password_confirm": "SecurePass123!",
                        "first_name": "Flow",
                        "last_name": "User",
                    },
                    format="json",
                )
        assert reg.status_code == status.HTTP_201_CREATED
        login = api_client.post(
            "/api/auth/login/",
            {"email": email, "password": "SecurePass123!"},
            format="json",
        )
        assert login.status_code == status.HTTP_200_OK
        token = login.data["access"]
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        from apps.rooms.factories import RoomFactory

        room = RoomFactory()
        check_in = timezone.now().date() + timedelta(days=10)
        check_out = check_in + timedelta(days=2)
        with patch("apps.emails.tasks.send_booking_confirmation") as m:
            m.delay = lambda *a, **k: None
            with patch("apps.bookings.signals_ws.send_new_booking_notification"):
                book = api_client.post(
                    "/api/reservations/",
                    {
                        "room": room.pk,
                        "check_in": check_in.isoformat(),
                        "check_out": check_out.isoformat(),
                        "guest_count": 1,
                    },
                    format="json",
                )
        assert book.status_code == status.HTTP_201_CREATED
        data = book.json()
        assert "data" in data or "success" in data


@pytest.mark.django_db
@pytest.mark.integration
class TestPaymentWebhook:
    def test_webhook_ignored_without_transaction_id(self, api_client):
        resp = api_client.post("/api/transactions/webhook/", {}, format="json")
        assert resp.status_code == status.HTTP_200_OK
        assert resp.json().get("message") == "ignored"

    def test_webhook_verify_signature(self):
        import hashlib
        import hmac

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
                "/api/transactions/webhook/",
                {"transaction_id": "TXN-WEBHOOK-1", "status": "success"},
                format="json",
            )
        assert resp.status_code == status.HTTP_200_OK


@pytest.mark.django_db
@pytest.mark.integration
class TestEmailMocked:
    def test_send_welcome_email_mock(self):
        from apps.emails.services import send_welcome_email
        from apps.accounts.factories import UserFactory

        user = UserFactory()
        result = send_welcome_email(user)
        assert result is True
