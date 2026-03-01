"""Unit tests for payments models."""
import pytest
from apps.payments.models import Payment, PaymentMethod, PaymentStatus
from apps.payments.factories import PaymentFactory


@pytest.mark.django_db
class TestPayment:
    def test_create(self):
        p = PaymentFactory(amount=99.99, transaction_id="TXN-UNIQ-001")
        assert p.pk is not None
        assert p.uuid is not None
        assert float(p.amount) == 99.99
        assert p.payment_method == PaymentMethod.CREDIT_CARD
        assert p.status == PaymentStatus.PENDING

    def test_str(self):
        p = PaymentFactory(transaction_id="TXN-STR")
        assert "TXN-STR" in str(p)
