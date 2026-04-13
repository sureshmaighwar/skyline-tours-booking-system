import django.core.validators
import django.db.models.deletion
import uuid
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("bookings", "0001_initial"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name="TransactionType",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        ("type", models.CharField(max_length=100, unique=True)),
                    ],
                    options={"db_table": "transaction_types"},
                ),
                migrations.CreateModel(
                    name="TransactionSource",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        ("source", models.CharField(max_length=100, unique=True)),
                    ],
                    options={"db_table": "transaction_sources"},
                ),
                migrations.CreateModel(
                    name="TransactionLog",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        ("amount", models.DecimalField(decimal_places=2, max_digits=10)),
                        ("payment_method", models.CharField(blank=True, max_length=50, null=True)),
                        ("payment_reference", models.CharField(blank=True, max_length=100, null=True)),
                        ("transaction_status", models.CharField(default="completed", max_length=20)),
                        ("gateway_response", models.JSONField(blank=True, default=dict, null=True)),
                        ("processed_at", models.DateTimeField(blank=True, null=True)),
                        ("notes", models.TextField(blank=True, null=True)),
                        ("creation_date", models.DateTimeField(auto_now_add=True, db_column="creation_date")),
                        ("created_by", models.CharField(blank=True, max_length=100, null=True)),
                        ("updated_at", models.DateTimeField(auto_now=True, db_column="updated_at")),
                        ("updated_by", models.CharField(blank=True, max_length=100, null=True)),
                        (
                            "processed_by",
                            models.ForeignKey(
                                blank=True,
                                db_column="processed_by",
                                null=True,
                                on_delete=django.db.models.deletion.SET_NULL,
                                related_name="processed_transactions",
                                to=settings.AUTH_USER_MODEL,
                            ),
                        ),
                        (
                            "reservation",
                            models.ForeignKey(
                                db_column="reservation_id",
                                on_delete=django.db.models.deletion.CASCADE,
                                related_name="transaction_logs",
                                to="bookings.reservation",
                            ),
                        ),
                        (
                            "transaction_source",
                            models.ForeignKey(
                                blank=True,
                                db_column="transaction_source_id",
                                null=True,
                                on_delete=django.db.models.deletion.SET_NULL,
                                related_name="transaction_logs",
                                to="payments.transactionsource",
                            ),
                        ),
                        (
                            "transaction_type",
                            models.ForeignKey(
                                db_column="transaction_type_id",
                                on_delete=django.db.models.deletion.RESTRICT,
                                related_name="transaction_logs",
                                to="payments.transactiontype",
                            ),
                        ),
                    ],
                    options={
                        "db_table": "transactions_log",
                        "ordering": ["-creation_date"],
                    },
                ),
            ],
            database_operations=[],
        ),
        migrations.CreateModel(
            name="Payment",
            fields=[
                ("id", models.BigAutoField(primary_key=True, serialize=False)),
                (
                    "uuid",
                    models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, unique=True),
                ),
                ("amount", models.DecimalField(decimal_places=2, max_digits=12, validators=[django.core.validators.MinValueValidator(0)])),
                ("payment_method", models.CharField(choices=[("credit_card", "Credit Card"), ("paypal", "PayPal"), ("cash_on_arrival", "Cash on Arrival")], max_length=24)),
                ("transaction_id", models.CharField(db_index=True, max_length=255, unique=True)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("pending", "Pending"),
                            ("success", "Success"),
                            ("failed", "Failed"),
                            ("refunded", "Refunded"),
                        ],
                        default="pending",
                        max_length=20,
                    ),
                ),
                ("gateway_response", models.JSONField(blank=True, default=dict)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "booking",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="payments",
                        to="bookings.reservation",
                    ),
                ),
            ],
            options={
                "db_table": "payments_payment",
                "ordering": ["-created_at"],
            },
        ),
    ]
