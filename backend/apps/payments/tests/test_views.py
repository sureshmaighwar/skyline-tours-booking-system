"""Payment webhook and list API tests."""
import pytest
from rest_framework import status

from apps.payments.factories import PaymentFactory
from apps.bookings.factories import BookingFactory


@pytest.mark.django_db
class TestPaymentViewSet:
    def test_list_requires_auth(self, api_client):
        resp = api_client.get("/api/transactions/payments/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_list_own_payments(self, authenticated_client):
        booking = BookingFactory(user=authenticated_client.user)
        PaymentFactory(booking=booking)
        resp = authenticated_client.get("/api/transactions/payments/")
        assert resp.status_code == status.HTTP_200_OK

    def test_webhook_allow_any_post(self, api_client):
        resp = api_client.post(
            "/api/transactions/webhook/",
            {"transaction_id": "nonexistent"},
            format="json",
        )
        assert resp.status_code == status.HTTP_200_OK
