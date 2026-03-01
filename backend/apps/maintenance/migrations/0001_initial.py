# MaintenanceSchedule model

import uuid
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ("rooms", "0003_room_new_fields"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="MaintenanceSchedule",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("uuid", models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, unique=True)),
                ("start_datetime", models.DateTimeField()),
                ("end_datetime", models.DateTimeField()),
                ("maintenance_type", models.CharField(choices=[("cleaning", "Cleaning"), ("repair", "Repair"), ("inspection", "Inspection"), ("deep_clean", "Deep Clean")], max_length=20)),
                ("status", models.CharField(choices=[("scheduled", "Scheduled"), ("in_progress", "In Progress"), ("completed", "Completed"), ("cancelled", "Cancelled")], default="scheduled", max_length=20)),
                ("notes", models.TextField(blank=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("room", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="maintenance_schedules", to="rooms.room")),
                ("scheduled_by", models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="scheduled_maintenance", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "db_table": "maintenance_maintenanceschedule",
                "ordering": ["start_datetime"],
            },
        ),
    ]
