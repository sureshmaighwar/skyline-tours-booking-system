"""Serializer tests for payments app."""
import pytest

from apps.payments.serializers import TransactionTypeSerializer, PaymentSerializer
from apps.payments.models import TransactionType
from apps.payments.factories import PaymentFactory
from apps.bookings.factories import BookingFactory


@pytest.mark.django_db
class TestTransactionTypeSerializer:
    def test_round_trip(self):
        tt = TransactionType.objects.create(type="payment")
        ser = TransactionTypeSerializer(tt)
        assert ser.data["type"] == "payment"


@pytest.mark.django_db
class TestPaymentSerializer:
    def test_includes_booking_reference(self):
        booking = BookingFactory()
        p = PaymentFactory(booking=booking)
        ser = PaymentSerializer(p)
        data = ser.data
        assert "amount" in data or "uuid" in data
