# OTA Booking.com integration: ota_room_mappings + reservations.ota_* columns

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("bookings", "0004_1_create_booking_core_tables_if_missing"),
        ("rooms", "0002_schema_db_column_alignment"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="OtaRoomMapping",
            fields=[
                ("id", models.BigAutoField(primary_key=True, serialize=False)),
                (
                    "match_substring",
                    models.CharField(db_column="match_substring", max_length=255),
                ),
                (
                    "priority",
                    models.PositiveSmallIntegerField(db_column="priority", default=0),
                ),
                (
                    "platform",
                    models.ForeignKey(
                        db_column="platform_id",
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="ota_room_mappings",
                        to="bookings.platform",
                    ),
                ),
                (
                    "room",
                    models.ForeignKey(
                        db_column="room_id",
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="ota_room_mappings",
                        to="rooms.room",
                    ),
                ),
            ],
            options={
                "db_table": "ota_room_mappings",
                "ordering": ["-priority", "-id"],
            },
        ),
        migrations.AddIndex(
            model_name="otaroommapping",
            index=models.Index(fields=["platform_id"], name="idx_ota_room_map_platform"),
        ),
        migrations.AddField(
            model_name="reservation",
            name="ota_source",
            field=models.CharField(
                blank=True,
                db_column="ota_source",
                help_text="e.g. booking.com when imported from extranet scraper",
                max_length=32,
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="reservation",
            name="ota_reservation_id",
            field=models.CharField(
                blank=True,
                db_column="ota_reservation_id",
                help_text="External reservation id (Booking res_id)",
                max_length=64,
                null=True,
            ),
        ),
        migrations.AddIndex(
            model_name="reservation",
            index=models.Index(
                fields=["ota_source", "ota_reservation_id"],
                name="idx_reservations_ota_ref",
            ),
        ),
        migrations.AddConstraint(
            model_name="reservation",
            constraint=models.UniqueConstraint(
                condition=(
                    models.Q(ota_reservation_id__isnull=False)
                    & ~models.Q(ota_reservation_id="")
                    & models.Q(ota_source__isnull=False)
                    & ~models.Q(ota_source="")
                ),
                fields=("ota_source", "ota_reservation_id"),
                name="uniq_reservation_ota_ref",
            ),
        ),
    ]
