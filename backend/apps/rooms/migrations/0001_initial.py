import django.db.models.deletion
from django.db import migrations, models

from config.room_schema_bootstrap import bootstrap_room_physical_tables


def _noop_reverse(apps, schema_editor):
    pass


def _bootstrap_rooms_physical_tables(apps, schema_editor):
    """
    SeparateDatabaseAndState below keeps migration state in sync with legacy schema but
    skips real DDL (database_operations=[]). On PostgreSQL and SQLite, ORM steps in
    bookings.0001 (e.g. BookingHold FK to rooms) require physical tables — create them here.
    """
    bootstrap_room_physical_tables(schema_editor)


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.RunPython(_bootstrap_rooms_physical_tables, _noop_reverse),
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name="RoomStatus",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        ("status", models.CharField(max_length=50, unique=True)),
                    ],
                    options={
                        "db_table": "room_status",
                        "ordering": ["status"],
                    },
                ),
                migrations.CreateModel(
                    name="RoomType",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        ("type", models.CharField(max_length=100, unique=True)),
                    ],
                    options={
                        "db_table": "room_type",
                        "ordering": ["type"],
                    },
                ),
                migrations.CreateModel(
                    name="Building",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        ("building_name", models.CharField(db_column="building_name", max_length=255)),
                        ("building_number", models.CharField(db_column="building_number", max_length=20)),
                        ("area", models.BigIntegerField()),
                        ("address", models.CharField(max_length=500)),
                    ],
                    options={
                        "db_table": "buildings",
                        "ordering": ["building_name"],
                    },
                ),
                migrations.CreateModel(
                    name="Amenity",
                    fields=[
                        ("id", models.AutoField(primary_key=True, serialize=False)),
                        ("name", models.CharField(max_length=100)),
                        ("description", models.TextField(blank=True, null=True)),
                    ],
                    options={"managed": False, "db_table": "amenity"},
                ),
                migrations.CreateModel(
                    name="Room",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        (
                            "room_name",
                            models.CharField(
                                blank=True,
                                db_column="room_name",
                                max_length=255,
                                null=True,
                            ),
                        ),
                        ("room_number", models.CharField(db_column="room_number", max_length=20, unique=True)),
                        ("floor_number", models.IntegerField(db_column="floor_number")),
                        ("capacity", models.IntegerField()),
                        ("max_beds", models.IntegerField(blank=True, db_column="max_beds", null=True)),
                        ("area_m2", models.DecimalField(db_column="area_m2", decimal_places=1, max_digits=5)),
                        ("bathrooms", models.IntegerField(blank=True, null=True)),
                        (
                            "websites_price_per_night",
                            models.DecimalField(db_column="websites_price_per_night", decimal_places=2, max_digits=10),
                        ),
                        ("is_available", models.BooleanField(db_column="is_available", default=True)),
                        (
                            "activation_date",
                            models.DateTimeField(blank=True, db_column="activation_date", null=True),
                        ),
                        (
                            "deactivation_date",
                            models.DateTimeField(blank=True, db_column="deactivation_date", null=True),
                        ),
                        ("created_at", models.DateTimeField(auto_now_add=True, db_column="created_at")),
                        ("updated_at", models.DateTimeField(auto_now=True, db_column="updated_at")),
                        (
                            "building",
                            models.ForeignKey(
                                blank=True,
                                db_column="building_id",
                                null=True,
                                on_delete=django.db.models.deletion.SET_NULL,
                                related_name="rooms",
                                to="rooms.building",
                            ),
                        ),
                        (
                            "room_status",
                            models.ForeignKey(
                                blank=True,
                                db_column="room_status_id",
                                null=True,
                                on_delete=django.db.models.deletion.RESTRICT,
                                related_name="rooms",
                                to="rooms.roomstatus",
                            ),
                        ),
                        (
                            "room_type",
                            models.ForeignKey(
                                blank=True,
                                db_column="room_type_id",
                                null=True,
                                on_delete=django.db.models.deletion.SET_NULL,
                                related_name="rooms",
                                to="rooms.roomtype",
                            ),
                        ),
                    ],
                    options={
                        "db_table": "rooms",
                        "ordering": ["floor_number", "room_number"],
                    },
                ),
                migrations.AddIndex(
                    model_name="room",
                    index=models.Index(fields=["room_type_id"], name="idx_rooms_room_type"),
                ),
                migrations.AddIndex(
                    model_name="room",
                    index=models.Index(fields=["room_status_id"], name="idx_rooms_room_status"),
                ),
                migrations.CreateModel(
                    name="RoomImage",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        ("image_url", models.CharField(db_column="image_url", max_length=500)),
                        ("image_order", models.IntegerField(db_column="image_order", default=0)),
                        ("is_primary", models.BooleanField(db_column="is_primary", default=False)),
                        (
                            "room",
                            models.ForeignKey(
                                db_column="room_id",
                                on_delete=django.db.models.deletion.CASCADE,
                                related_name="images",
                                to="rooms.room",
                            ),
                        ),
                    ],
                    options={
                        "db_table": "room_images",
                        "ordering": ["image_order", "id"],
                    },
                ),
                migrations.AddIndex(
                    model_name="roomimage",
                    index=models.Index(fields=["room_id"], name="idx_room_images_room_id"),
                ),
                migrations.CreateModel(
                    name="RoomAmenity",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        (
                            "amenity",
                            models.ForeignKey(
                                db_column="amenity_id",
                                on_delete=django.db.models.deletion.DO_NOTHING,
                                to="rooms.amenity",
                            ),
                        ),
                        (
                            "room",
                            models.ForeignKey(
                                db_column="room_id",
                                on_delete=django.db.models.deletion.DO_NOTHING,
                                to="rooms.room",
                            ),
                        ),
                    ],
                    options={"managed": False, "db_table": "room_amenity"},
                ),
            ],
            database_operations=[],
        ),
    ]
