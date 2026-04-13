"""API tests: /api/transactions/."""
import pytest
from rest_framework import status

from apps.payments.factories import PaymentFactory
from apps.bookings.factories import BookingFactory


@pytest.mark.django_db
@pytest.mark.api
class TestTransactionAPI:
    def test_types_list_public(self, api_client):
        r = api_client.get("/api/transactions/types/")
        assert r.status_code == status.HTTP_200_OK

    def test_sources_list_public(self, api_client):
        r = api_client.get("/api/transactions/sources/")
        assert r.status_code == status.HTTP_200_OK

    def test_logs_require_auth(self, api_client):
        r = api_client.get("/api/transactions/logs/")
        assert r.status_code == status.HTTP_401_UNAUTHORIZED

    def test_logs_authenticated(self, authenticated_client):
        b = BookingFactory(user=authenticated_client.user)
        PaymentFactory(booking=b)
        r = authenticated_client.get("/api/transactions/logs/")
        assert r.status_code == status.HTTP_200_OK
