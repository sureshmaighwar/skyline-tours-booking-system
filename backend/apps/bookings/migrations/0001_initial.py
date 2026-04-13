import django.core.validators
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("accounts", "0001_initial"),
        ("rooms", "0001_initial"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name="CancelationReason",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        ("reason", models.CharField(max_length=255)),
                        ("category", models.CharField(blank=True, max_length=50, null=True)),
                        ("is_refundable", models.BooleanField(db_column="is_refundable", default=True)),
                        (
                            "default_refund_rate",
                            models.DecimalField(
                                db_column="default_refund_rate",
                                decimal_places=2,
                                default=1.0,
                                max_digits=3,
                            ),
                        ),
                    ],
                    options={"db_table": "cancelation_reasons"},
                ),
                migrations.CreateModel(
                    name="Platform",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        ("name", models.CharField(max_length=100, unique=True)),
                        ("description", models.TextField(blank=True, null=True)),
                        ("joining_date", models.DateField(blank=True, db_column="joining_date", null=True)),
                        (
                            "deactivation_date",
                            models.DateField(blank=True, db_column="deactivation_date", null=True),
                        ),
                        (
                            "commission_rate",
                            models.DecimalField(decimal_places=4, default=0.0, max_digits=5),
                        ),
                        (
                            "usd_exchange_rate",
                            models.DecimalField(
                                db_column="usd_exchange_rate",
                                decimal_places=4,
                                default=1.0,
                                max_digits=10,
                            ),
                        ),
                        ("is_active", models.BooleanField(db_column="is_active", default=True)),
                        ("created_at", models.DateTimeField(auto_now_add=True, db_column="created_at")),
                        ("updated_at", models.DateTimeField(auto_now=True, db_column="updated_at")),
                    ],
                    options={
                        "db_table": "platforms",
                        "ordering": ["name"],
                    },
                ),
                migrations.CreateModel(
                    name="RoomPlatform",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        (
                            "platform_price_usd",
                            models.DecimalField(decimal_places=2, max_digits=10),
                        ),
                        (
                            "usd_exchange_rate",
                            models.DecimalField(decimal_places=4, default=1.0, max_digits=10),
                        ),
                        ("description", models.TextField(blank=True, null=True)),
                        (
                            "platform_room_url",
                            models.CharField(blank=True, max_length=500, null=True),
                        ),
                        ("wifi", models.BooleanField(default=False)),
                        ("air_conditioning", models.BooleanField(db_column="air_conditioning", default=False)),
                        ("heating", models.BooleanField(default=False)),
                        ("parking", models.BooleanField(default=False)),
                        ("tv", models.BooleanField(default=False)),
                        ("mini_bar", models.BooleanField(db_column="mini_bar", default=False)),
                        ("safe", models.BooleanField(default=False)),
                        ("balcony", models.BooleanField(default=False)),
                        ("hair_dryer", models.BooleanField(db_column="hair_dryer", default=False)),
                        ("kitchen", models.BooleanField(default=False)),
                        ("is_active", models.BooleanField(db_column="is_active", default=True)),
                        (
                            "last_synced_at",
                            models.DateTimeField(blank=True, db_column="last_synced_at", null=True),
                        ),
                        (
                            "platform",
                            models.ForeignKey(
                                db_column="platform_id",
                                on_delete=django.db.models.deletion.RESTRICT,
                                related_name="room_platforms",
                                to="bookings.platform",
                            ),
                        ),
                        (
                            "room",
                            models.ForeignKey(
                                db_column="room_id",
                                on_delete=django.db.models.deletion.CASCADE,
                                related_name="room_platforms",
                                to="rooms.room",
                            ),
                        ),
                    ],
                    options={
                        "db_table": "room_platforms",
                    },
                ),
                migrations.AddConstraint(
                    model_name="roomplatform",
                    constraint=models.UniqueConstraint(
                        fields=("room", "platform"),
                        name="room_platforms_unique",
                    ),
                ),
                migrations.AddIndex(
                    model_name="roomplatform",
                    index=models.Index(fields=["room_id"], name="idx_room_platforms_room_id"),
                ),
                migrations.AddIndex(
                    model_name="roomplatform",
                    index=models.Index(fields=["platform_id"], name="idx_room_platforms_platform_id"),
                ),
                migrations.CreateModel(
                    name="Reservation",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        (
                            "creation_date",
                            models.DateTimeField(auto_now_add=True, db_column="creation_date"),
                        ),
                        ("check_in", models.DateField(db_column="check_in")),
                        ("check_out", models.DateField(db_column="check_out")),
                        ("notes", models.TextField(blank=True, null=True)),
                        ("total_payment", models.DecimalField(decimal_places=2, max_digits=10)),
                        ("actually_paid", models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                        ("confirmed", models.BooleanField(default=False)),
                        ("confirmation_date", models.DateTimeField(blank=True, null=True)),
                        ("confirmed_by", models.CharField(blank=True, max_length=100, null=True)),
                        ("canceled", models.BooleanField(default=False)),
                        ("cancelation_date", models.DateTimeField(blank=True, null=True)),
                        ("canceled_by", models.CharField(blank=True, max_length=100, null=True)),
                        ("cancelation_note", models.TextField(blank=True, null=True)),
                        (
                            "cancelation_policy_rate",
                            models.DecimalField(decimal_places=2, default=1.0, max_digits=3),
                        ),
                        ("hold", models.BooleanField(default=False)),
                        ("holding_date", models.DateTimeField(blank=True, null=True)),
                        ("held_by", models.CharField(blank=True, max_length=100, null=True)),
                        ("created_at", models.DateTimeField(auto_now_add=True, db_column="created_at")),
                        ("updated_at", models.DateTimeField(auto_now=True, db_column="updated_at")),
                        (
                            "cancelation_reason_ref",
                            models.ForeignKey(
                                blank=True,
                                db_column="cancelation_reason_id",
                                null=True,
                                on_delete=django.db.models.deletion.SET_NULL,
                                related_name="reservations",
                                to="bookings.cancelationreason",
                            ),
                        ),
                        (
                            "platform",
                            models.ForeignKey(
                                blank=True,
                                db_column="platform_id",
                                null=True,
                                on_delete=django.db.models.deletion.SET_NULL,
                                related_name="reservations",
                                to="bookings.platform",
                            ),
                        ),
                        (
                            "room",
                            models.ForeignKey(
                                db_column="room_id",
                                on_delete=django.db.models.deletion.RESTRICT,
                                related_name="reservations",
                                to="rooms.room",
                            ),
                        ),
                        (
                            "user",
                            models.ForeignKey(
                                blank=True,
                                db_column="user_id",
                                null=True,
                                on_delete=django.db.models.deletion.SET_NULL,
                                related_name="reservations",
                                to=settings.AUTH_USER_MODEL,
                            ),
                        ),
                    ],
                    options={"db_table": "reservations"},
                ),
                migrations.AddIndex(
                    model_name="reservation",
                    index=models.Index(fields=["user_id"], name="idx_reservations_user_id"),
                ),
                migrations.AddIndex(
                    model_name="reservation",
                    index=models.Index(fields=["room_id"], name="idx_reservations_room_id"),
                ),
                migrations.AddIndex(
                    model_name="reservation",
                    index=models.Index(fields=["platform_id"], name="idx_reservations_platform_id"),
                ),
                migrations.AddIndex(
                    model_name="reservation",
                    index=models.Index(fields=["check_in", "check_out"], name="idx_reservations_dates"),
                ),
            ],
            database_operations=[],
        ),
        migrations.CreateModel(
            name="BookingHold",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("expires_at", models.DateTimeField(db_index=True)),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "room",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="booking_holds",
                        to="rooms.room",
                    ),
                ),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="booking_holds",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "db_table": "bookings_bookinghold",
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="Review",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("rating", models.PositiveSmallIntegerField(validators=[django.core.validators.MinValueValidator(1), django.core.validators.MaxValueValidator(5)])),
                ("comment", models.TextField()),
                ("verified", models.BooleanField(default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "booking",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="review",
                        to="bookings.reservation",
                    ),
                ),
            ],
            options={
                "db_table": "bookings_review",
                "ordering": ["-created_at"],
            },
        ),
    ]
