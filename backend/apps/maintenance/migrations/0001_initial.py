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
                    name="MaintenanceSchedule",
                    fields=[
                        ("id", models.AutoField(primary_key=True, serialize=False)),
                        ("start_datetime", models.DateTimeField()),
                        ("end_datetime", models.DateTimeField()),
                        ("maintenance_type", models.CharField(blank=True, max_length=50)),
                        ("status", models.CharField(default="scheduled", max_length=20)),
                        ("notes", models.TextField(blank=True)),
                        (
                            "room",
                            models.ForeignKey(
                                db_column="room_id",
                                on_delete=django.db.models.deletion.CASCADE,
                                related_name="maintenance_schedules",
                                to="rooms.room",
                            ),
                        ),
                        (
                            "scheduled_by",
                            models.ForeignKey(
                                blank=True,
                                db_column="scheduled_by_id",
                                null=True,
                                on_delete=django.db.models.deletion.SET_NULL,
                                related_name="scheduled_maintenance",
                                to=settings.AUTH_USER_MODEL,
                            ),
                        ),
                    ],
                    options={
                        "db_table": "maintenance_schedule",
                        "managed": False,
                        "ordering": ["start_datetime"],
                    },
                ),
            ],
            database_operations=[],
        ),
    ]
