"""
Payments — new_schema: transaction_types, transaction_sources, transactions_log.

Gateway checkout sessions (Stripe/PayPal-style flow) use table gateway_payments.
Ledger / posted amounts use transactions_log (and trigger updates reservations.actually_paid).
"""
import uuid

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class PaymentMethod(models.TextChoices):
    CREDIT_CARD = "credit_card", "Credit Card"
    PAYPAL = "paypal", "PayPal"
    CASH_ON_ARRIVAL = "cash_on_arrival", "Cash on Arrival"


class PaymentStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    SUCCESS = "success", "Success"
    FAILED = "failed", "Failed"
    REFUNDED = "refunded", "Refunded"


class TransactionType(models.Model):
    """public.transaction_types"""

    id = models.BigAutoField(primary_key=True)
    type = models.CharField(max_length=100, unique=True, db_column="type")

    class Meta:
        db_table = "transaction_types"

    def __str__(self):
        return self.type


class TransactionSource(models.Model):
    """public.transaction_sources"""

    id = models.BigAutoField(primary_key=True)
    source = models.CharField(max_length=100, unique=True, db_column="source")

    class Meta:
        db_table = "transaction_sources"

    def __str__(self):
        return self.source


class TransactionLog(models.Model):
    """public.transactions_log"""

    id = models.BigAutoField(primary_key=True)
    reservation = models.ForeignKey(
        "bookings.Reservation",
        on_delete=models.CASCADE,
        related_name="transaction_logs",
        db_column="reservation_id",
    )
    transaction_type = models.ForeignKey(
        TransactionType,
        on_delete=models.RESTRICT,
        related_name="transaction_logs",
        db_column="transaction_type_id",
    )
    transaction_source = models.ForeignKey(
        TransactionSource,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="transaction_logs",
        db_column="transaction_source_id",
    )
    amount = models.DecimalField(
        max_digits=10, decimal_places=2, db_column="amount"
    )
    payment_method = models.CharField(
        max_length=50, blank=True, null=True, db_column="payment_method"
    )
    payment_reference = models.CharField(
        max_length=100, blank=True, null=True, db_column="payment_reference"
    )
    transaction_status = models.CharField(
        max_length=20, default="completed", db_column="transaction_status"
    )
    gateway_response = models.JSONField(
        blank=True, null=True, db_column="gateway_response"
    )
    processed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="processed_transactions",
        db_column="processed_by",
    )
    processed_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True, null=True)
    creation_date = models.DateTimeField(auto_now_add=True, db_column="creation_date")
    created_by = models.CharField(max_length=100, blank=True, null=True)
    updated_at = models.DateTimeField(auto_now=True, db_column="updated_at")
    updated_by = models.CharField(max_length=100, blank=True, null=True)

    class Meta:
        db_table = "transactions_log"
        ordering = ["-creation_date"]
        # Index idx_transactions_log_reservation_id exists in DB (new_schema.sql);
        # not declared here: Django limits index names to 30 chars (models.E034).

    def __str__(self):
        return f"Txn {self.pk} amount={self.amount}"


class Payment(models.Model):
    """Gateway payment row — Django-managed."""

    id = models.BigAutoField(primary_key=True)
    uuid = models.UUIDField(
        unique=True,
        default=uuid.uuid4,
        editable=False,
        db_index=True,
        db_column="uuid",
    )
    booking = models.ForeignKey(
        "bookings.Reservation",
        on_delete=models.CASCADE,
        related_name="payments",
        db_column="booking_id",
    )
    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(0)],
        db_column="amount",
    )
    payment_method = models.CharField(
        max_length=50,
        choices=PaymentMethod.choices,
        db_column="payment_method",
    )
    transaction_id = models.CharField(
        max_length=100, unique=True, db_index=True, db_column="transaction_id"
    )
    status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
        db_column="status",
    )
    gateway_response = models.JSONField(
        blank=True, null=True, db_column="gateway_response"
    )
    created_at = models.DateTimeField(auto_now_add=True, db_column="created_at")
    updated_at = models.DateTimeField(auto_now=True, db_column="updated_at")

    class Meta:
        db_table = "gateway_payments"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.transaction_id} - {self.amount} ({self.status})"
