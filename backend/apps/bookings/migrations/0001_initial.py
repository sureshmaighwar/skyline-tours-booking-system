import django.core.validators
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

from config.room_schema_bootstrap import bootstrap_room_physical_tables


def _noop_reverse(apps, schema_editor):
    pass


def _bootstrap_bookings_core_tables(apps, schema_editor):
    """
    The SeparateDatabaseAndState block below is state-only (database_operations=[]).
    ORM CreateModel steps after it need real tables for: BookingHold (rooms, users),
    Review (reservations). Create core booking tables on PostgreSQL and SQLite.

    Ensure room core tables exist before FKs to rooms (idempotent; mirrors rooms.0001).
    """
    bootstrap_room_physical_tables(schema_editor)
    conn = schema_editor.connection
    vendor = conn.vendor

    if vendor == "sqlite":
        with conn.cursor() as cursor:
            cursor.execute(
                'SELECT 1 FROM sqlite_master WHERE type="table" AND name="reservations"'
            )
            if cursor.fetchone():
                return
        schema_editor.execute(
            """
            CREATE TABLE IF NOT EXISTS "cancelation_reasons" (
                "id" integer NOT NULL PRIMARY KEY AUTOINCREMENT,
                "reason" varchar(255) NOT NULL,
                "category" varchar(50) NULL,
                "is_refundable" integer NOT NULL DEFAULT 1,
                "default_refund_rate" numeric NOT NULL DEFAULT 1.0
            );
            """
        )
        schema_editor.execute(
            """
            CREATE TABLE IF NOT EXISTS "platforms" (
                "id" integer NOT NULL PRIMARY KEY AUTOINCREMENT,
                "name" varchar(100) NOT NULL UNIQUE,
                "description" text NULL,
                "joining_date" date NULL,
                "deactivation_date" date NULL,
                "commission_rate" numeric NOT NULL DEFAULT 0,
                "usd_exchange_rate" numeric NOT NULL DEFAULT 1,
                "is_active" integer NOT NULL DEFAULT 1,
                "created_at" datetime NOT NULL,
                "updated_at" datetime NOT NULL
            );
            """
        )
        schema_editor.execute(
            """
            CREATE TABLE IF NOT EXISTS "room_platforms" (
                "id" integer NOT NULL PRIMARY KEY AUTOINCREMENT,
                "platform_price_usd" numeric NOT NULL,
                "usd_exchange_rate" numeric NOT NULL DEFAULT 1,
                "description" text NULL,
                "platform_room_url" varchar(500) NULL,
                "wifi" integer NOT NULL DEFAULT 0,
                "air_conditioning" integer NOT NULL DEFAULT 0,
                "heating" integer NOT NULL DEFAULT 0,
                "parking" integer NOT NULL DEFAULT 0,
                "tv" integer NOT NULL DEFAULT 0,
                "mini_bar" integer NOT NULL DEFAULT 0,
                "safe" integer NOT NULL DEFAULT 0,
                "balcony" integer NOT NULL DEFAULT 0,
                "hair_dryer" integer NOT NULL DEFAULT 0,
                "kitchen" integer NOT NULL DEFAULT 0,
                "is_active" integer NOT NULL DEFAULT 1,
                "last_synced_at" datetime NULL,
                "platform_id" bigint NOT NULL REFERENCES "platforms" ("id"),
                "room_id" bigint NOT NULL REFERENCES "rooms" ("id"),
                UNIQUE ("room_id", "platform_id")
            );
            """
        )
        schema_editor.execute(
            """
            CREATE TABLE IF NOT EXISTS "reservations" (
                "id" integer NOT NULL PRIMARY KEY AUTOINCREMENT,
                "creation_date" datetime NOT NULL,
                "check_in" date NOT NULL,
                "check_out" date NOT NULL,
                "notes" text NULL,
                "total_payment" numeric NOT NULL,
                "actually_paid" numeric NOT NULL DEFAULT 0,
                "confirmed" integer NOT NULL DEFAULT 0,
                "confirmation_date" datetime NULL,
                "confirmed_by" varchar(100) NULL,
                "canceled" integer NOT NULL DEFAULT 0,
                "cancelation_date" datetime NULL,
                "canceled_by" varchar(100) NULL,
                "cancelation_note" text NULL,
                "cancelation_policy_rate" numeric NOT NULL DEFAULT 1.0,
                "hold" integer NOT NULL DEFAULT 0,
                "holding_date" datetime NULL,
                "held_by" varchar(100) NULL,
                "created_at" datetime NOT NULL,
                "updated_at" datetime NOT NULL,
                "cancelation_reason_id" bigint NULL REFERENCES "cancelation_reasons" ("id"),
                "platform_id" bigint NULL REFERENCES "platforms" ("id"),
                "room_id" bigint NOT NULL REFERENCES "rooms" ("id"),
                "user_id" bigint NULL REFERENCES "users" ("id")
            );
            """
        )
        schema_editor.execute(
            'CREATE INDEX IF NOT EXISTS "idx_reservations_user_id" ON "reservations" ("user_id");'
        )
        schema_editor.execute(
            'CREATE INDEX IF NOT EXISTS "idx_reservations_room_id" ON "reservations" ("room_id");'
        )
        schema_editor.execute(
            'CREATE INDEX IF NOT EXISTS "idx_reservations_platform_id" ON "reservations" ("platform_id");'
        )
        schema_editor.execute(
            'CREATE INDEX IF NOT EXISTS "idx_reservations_dates" ON "reservations" ("check_in", "check_out");'
        )
        schema_editor.execute(
            'CREATE INDEX IF NOT EXISTS "idx_room_platforms_room_id" ON "room_platforms" ("room_id");'
        )
        schema_editor.execute(
            'CREATE INDEX IF NOT EXISTS "idx_room_platforms_platform_id" ON "room_platforms" ("platform_id");'
        )
        return

    if vendor == "postgresql":
        with conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT 1 FROM information_schema.tables
                WHERE table_schema = current_schema() AND table_name = 'reservations'
                """
            )
            if cursor.fetchone():
                return
        schema_editor.execute(
            """
            CREATE TABLE IF NOT EXISTS "cancelation_reasons" (
                "id" bigint NOT NULL PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY,
                "reason" varchar(255) NOT NULL,
                "category" varchar(50) NULL,
                "is_refundable" boolean NOT NULL DEFAULT true,
                "default_refund_rate" numeric(3, 2) NOT NULL DEFAULT 1.0
            );
            """
        )
        schema_editor.execute(
            """
            CREATE TABLE IF NOT EXISTS "platforms" (
                "id" bigint NOT NULL PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY,
                "name" varchar(100) NOT NULL UNIQUE,
                "description" text NULL,
                "joining_date" date NULL,
                "deactivation_date" date NULL,
                "commission_rate" numeric(5, 4) NOT NULL DEFAULT 0,
                "usd_exchange_rate" numeric(10, 4) NOT NULL DEFAULT 1,
                "is_active" boolean NOT NULL DEFAULT true,
                "created_at" timestamp with time zone NOT NULL DEFAULT NOW(),
                "updated_at" timestamp with time zone NOT NULL DEFAULT NOW()
            );
            """
        )
        schema_editor.execute(
            """
            CREATE TABLE IF NOT EXISTS "room_platforms" (
                "id" bigint NOT NULL PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY,
                "platform_price_usd" numeric(10, 2) NOT NULL,
                "usd_exchange_rate" numeric(10, 4) NOT NULL DEFAULT 1,
                "description" text NULL,
                "platform_room_url" varchar(500) NULL,
                "wifi" boolean NOT NULL DEFAULT false,
                "air_conditioning" boolean NOT NULL DEFAULT false,
                "heating" boolean NOT NULL DEFAULT false,
                "parking" boolean NOT NULL DEFAULT false,
                "tv" boolean NOT NULL DEFAULT false,
                "mini_bar" boolean NOT NULL DEFAULT false,
                "safe" boolean NOT NULL DEFAULT false,
                "balcony" boolean NOT NULL DEFAULT false,
                "hair_dryer" boolean NOT NULL DEFAULT false,
                "kitchen" boolean NOT NULL DEFAULT false,
                "is_active" boolean NOT NULL DEFAULT true,
                "last_synced_at" timestamp with time zone NULL,
                "platform_id" bigint NOT NULL,
                "room_id" bigint NOT NULL,
                CONSTRAINT "room_platforms_platform_id_fkey" FOREIGN KEY ("platform_id")
                    REFERENCES "platforms" ("id") DEFERRABLE INITIALLY DEFERRED,
                CONSTRAINT "room_platforms_room_id_fkey" FOREIGN KEY ("room_id")
                    REFERENCES "rooms" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
                CONSTRAINT "room_platforms_unique" UNIQUE ("room_id", "platform_id")
            );
            """
        )
        schema_editor.execute(
            """
            CREATE TABLE IF NOT EXISTS "reservations" (
                "id" bigint NOT NULL PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY,
                "creation_date" timestamp with time zone NOT NULL DEFAULT NOW(),
                "check_in" date NOT NULL,
                "check_out" date NOT NULL,
                "notes" text NULL,
                "total_payment" numeric(10, 2) NOT NULL,
                "actually_paid" numeric(10, 2) NOT NULL DEFAULT 0,
                "confirmed" boolean NOT NULL DEFAULT false,
                "confirmation_date" timestamp with time zone NULL,
                "confirmed_by" varchar(100) NULL,
                "canceled" boolean NOT NULL DEFAULT false,
                "cancelation_date" timestamp with time zone NULL,
                "canceled_by" varchar(100) NULL,
                "cancelation_note" text NULL,
                "cancelation_policy_rate" numeric(3, 2) NOT NULL DEFAULT 1.0,
                "hold" boolean NOT NULL DEFAULT false,
                "holding_date" timestamp with time zone NULL,
                "held_by" varchar(100) NULL,
                "created_at" timestamp with time zone NOT NULL DEFAULT NOW(),
                "updated_at" timestamp with time zone NOT NULL DEFAULT NOW(),
                "cancelation_reason_id" bigint NULL,
                "platform_id" bigint NULL,
                "room_id" bigint NOT NULL,
                "user_id" bigint NULL,
                CONSTRAINT "reservations_cancelation_reason_id_fkey" FOREIGN KEY ("cancelation_reason_id")
                    REFERENCES "cancelation_reasons" ("id") DEFERRABLE INITIALLY DEFERRED,
                CONSTRAINT "reservations_platform_id_fkey" FOREIGN KEY ("platform_id")
                    REFERENCES "platforms" ("id") DEFERRABLE INITIALLY DEFERRED,
                CONSTRAINT "reservations_room_id_fkey" FOREIGN KEY ("room_id")
                    REFERENCES "rooms" ("id") DEFERRABLE INITIALLY DEFERRED,
                CONSTRAINT "reservations_user_id_fkey" FOREIGN KEY ("user_id")
                    REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
            );
            """
        )
        schema_editor.execute(
            'CREATE INDEX IF NOT EXISTS "idx_reservations_user_id" ON "reservations" ("user_id");'
        )
        schema_editor.execute(
            'CREATE INDEX IF NOT EXISTS "idx_reservations_room_id" ON "reservations" ("room_id");'
        )
        schema_editor.execute(
            'CREATE INDEX IF NOT EXISTS "idx_reservations_platform_id" ON "reservations" ("platform_id");'
        )
        schema_editor.execute(
            'CREATE INDEX IF NOT EXISTS "idx_reservations_dates" ON "reservations" ("check_in", "check_out");'
        )
        schema_editor.execute(
            'CREATE INDEX IF NOT EXISTS "idx_room_platforms_room_id" ON "room_platforms" ("room_id");'
        )
        schema_editor.execute(
            'CREATE INDEX IF NOT EXISTS "idx_room_platforms_platform_id" ON "room_platforms" ("platform_id");'
        )
        return


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("accounts", "0001_initial"),
        ("rooms", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(_bootstrap_bookings_core_tables, _noop_reverse),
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
