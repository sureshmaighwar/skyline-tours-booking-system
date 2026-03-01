"""
Payments API serializers.
"""
from rest_framework import serializers
from .models import Payment, PaymentMethod, PaymentStatus


class PaymentSerializer(serializers.ModelSerializer):
    booking_reference = serializers.CharField(source="booking.booking_reference", read_only=True)

    class Meta:
        model = Payment
        fields = [
            "uuid",
            "booking",
            "booking_reference",
            "amount",
            "payment_method",
            "transaction_id",
            "status",
            "gateway_response",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["uuid", "transaction_id", "status", "gateway_response", "created_at", "updated_at"]


class PaymentCreateSerializer(serializers.Serializer):
    """Payload for initiating payment: booking uuid and optional callback_url."""
    booking_uuid = serializers.UUIDField()
    callback_url = serializers.URLField(required=False, allow_blank=True)
    payment_method = serializers.ChoiceField(choices=PaymentMethod.choices, default=PaymentMethod.CREDIT_CARD)
