"""
Payments API serializers — transactions_log (FinalDB) + gateway Payment.
"""
from decimal import Decimal

from rest_framework import serializers

from .models import Payment, PaymentMethod, PaymentStatus, TransactionLog, TransactionType, TransactionSource


class TransactionTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = TransactionType
        fields = ["id", "type"]
        read_only_fields = ["id"]


class TransactionSourceSerializer(serializers.ModelSerializer):
    class Meta:
        model = TransactionSource
        fields = ["id", "source"]
        read_only_fields = ["id"]


class TransactionLogSerializer(serializers.ModelSerializer):
    """public.transactions_log — nested type/source + reservation id as display string."""

    reservation_number = serializers.CharField(source="reservation_id", read_only=True)
    transaction_type_name = serializers.CharField(
        source="transaction_type.type", read_only=True, allow_null=True
    )
    transaction_source_name = serializers.CharField(
        source="transaction_source.source", read_only=True, allow_null=True
    )
    transaction_type_detail = TransactionTypeSerializer(
        source="transaction_type", read_only=True, allow_null=True
    )
    transaction_source_detail = TransactionSourceSerializer(
        source="transaction_source", read_only=True, allow_null=True
    )

    class Meta:
        model = TransactionLog
        fields = [
            "id",
            "reservation",
            "reservation_number",
            "transaction_type",
            "transaction_type_name",
            "transaction_type_detail",
            "transaction_source",
            "transaction_source_name",
            "transaction_source_detail",
            "amount",
            "payment_method",
            "payment_reference",
            "transaction_status",
            "gateway_response",
            "processed_by",
            "processed_at",
            "notes",
            "creation_date",
            "created_by",
            "updated_at",
            "updated_by",
        ]
        read_only_fields = [
            "creation_date",
            "updated_at",
        ]


class CreateLedgerPaymentSerializer(serializers.Serializer):
    """POST /api/transactions/create/ — record a completed payment row (ledger)."""

    reservation_id = serializers.IntegerField(min_value=1)
    amount = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.01")
    )
    transaction_source_id = serializers.IntegerField(required=False, allow_null=True)
    payment_method = serializers.CharField(required=False, allow_blank=True, max_length=50)
    payment_reference = serializers.CharField(required=False, allow_blank=True, max_length=100)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class PaymentSerializer(serializers.ModelSerializer):
    reservation_id = serializers.IntegerField(source="booking_id", read_only=True)

    class Meta:
        model = Payment
        fields = [
            "uuid",
            "reservation_id",
            "amount",
            "payment_method",
            "transaction_id",
            "status",
            "gateway_response",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "uuid",
            "transaction_id",
            "status",
            "gateway_response",
            "created_at",
            "updated_at",
        ]


class PaymentCreateSerializer(serializers.Serializer):
    """Initiate payment for a reservation."""

    reservation_id = serializers.IntegerField(min_value=1)
    callback_url = serializers.URLField(required=False, allow_blank=True)
    payment_method = serializers.ChoiceField(choices=PaymentMethod.choices, default=PaymentMethod.CREDIT_CARD)
