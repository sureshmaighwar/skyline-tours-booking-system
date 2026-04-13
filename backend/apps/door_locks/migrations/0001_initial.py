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
                    name="DoorLock",
                    fields=[
                        ("id", models.AutoField(primary_key=True, serialize=False)),
                        ("lock_serial_number", models.CharField(blank=True, max_length=100, null=True, unique=True)),
                        ("card_id", models.CharField(blank=True, max_length=255)),
                        ("access_code", models.CharField(blank=True, max_length=50)),
                        ("last_accessed", models.DateTimeField(blank=True, null=True)),
                        (
                            "status",
                            models.CharField(
                                choices=[("active", "Active"), ("inactive", "Inactive"), ("error", "Error")],
                                default="active",
                                max_length=20,
                            ),
                        ),
                        ("battery_level", models.IntegerField(blank=True, null=True)),
                        ("firmware_version", models.CharField(blank=True, max_length=50)),
                        (
                            "room",
                            models.OneToOneField(
                                db_column="room_id",
                                on_delete=django.db.models.deletion.CASCADE,
                                related_name="door_lock",
                                to="rooms.room",
                            ),
                        ),
                    ],
                    options={
                        "db_table": "door_lock",
                        "managed": False,
                    },
                ),
                migrations.CreateModel(
                    name="AccessLog",
                    fields=[
                        ("id", models.AutoField(primary_key=True, serialize=False)),
                        ("access_time", models.DateTimeField(auto_now_add=True)),
                        ("access_method", models.CharField(blank=True, max_length=50)),
                        ("success", models.BooleanField(blank=True, null=True)),
                        ("error_message", models.TextField(blank=True)),
                        (
                            "lock",
                            models.ForeignKey(
                                db_column="lock_id",
                                on_delete=django.db.models.deletion.CASCADE,
                                related_name="access_logs",
                                to="door_locks.doorlock",
                            ),
                        ),
                        (
                            "user",
                            models.ForeignKey(
                                blank=True,
                                db_column="user_id",
                                null=True,
                                on_delete=django.db.models.deletion.SET_NULL,
                                related_name="lock_access_logs",
                                to=settings.AUTH_USER_MODEL,
                            ),
                        ),
                    ],
                    options={
                        "db_table": "access_log",
                        "managed": False,
                        "ordering": ["-access_time"],
                    },
                ),
                migrations.CreateModel(
                    name="CardLockInboundEvent",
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
                        ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                        ("hotel_id", models.CharField(db_index=True, max_length=64)),
                        ("device_id", models.CharField(db_index=True, max_length=128)),
                        ("source", models.CharField(blank=True, max_length=64)),
                        ("source_table", models.CharField(db_index=True, max_length=64)),
                        ("source_key", models.CharField(max_length=255)),
                        ("event_type", models.CharField(db_index=True, max_length=64)),
                        ("event_time", models.DateTimeField(blank=True, null=True)),
                        ("data", models.JSONField(default=dict)),
                        ("remote_ip", models.CharField(blank=True, max_length=45)),
                    ],
                    options={
                        "db_table": "door_locks_cardlockinboundevent",
                        "managed": False,
                        "ordering": ["-created_at"],
                    },
                ),
            ],
            database_operations=[],
        ),
    ]
