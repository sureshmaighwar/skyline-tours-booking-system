# Add DoorLock new fields and AccessLog

import uuid
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion
import django.core.validators


def backfill_lock_serial(apps, schema_editor):
    DoorLock = apps.get_model("door_locks", "DoorLock")
    for lock in DoorLock.objects.all():
        if not getattr(lock, "lock_serial_number", None) or lock.lock_serial_number == "":
            lock.lock_serial_number = lock.device_id or f"SN-{lock.id}"
            lock.uuid = uuid.uuid4()
            lock.save(update_fields=["lock_serial_number", "uuid"])


class Migration(migrations.Migration):

    dependencies = [
        ("door_locks", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="doorlock",
            name="uuid",
            field=models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, null=True, unique=True),
        ),
        migrations.AddField(
            model_name="doorlock",
            name="lock_serial_number",
            field=models.CharField(db_index=True, max_length=64, null=True, unique=True),
        ),
        migrations.AddField(
            model_name="doorlock",
            name="card_id_encrypted",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="doorlock",
            name="access_code_encrypted",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="doorlock",
            name="last_accessed",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="doorlock",
            name="status",
            field=models.CharField(
                choices=[("active", "Active"), ("inactive", "Inactive"), ("error", "Error")],
                default="active",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="doorlock",
            name="battery_level",
            field=models.IntegerField(blank=True, default=100, null=True, validators=[django.core.validators.MinValueValidator(0), django.core.validators.MaxValueValidator(100)]),
        ),
        migrations.AddField(
            model_name="doorlock",
            name="firmware_version",
            field=models.CharField(blank=True, max_length=32),
        ),
        migrations.RunPython(backfill_lock_serial, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="doorlock",
            name="lock_serial_number",
            field=models.CharField(db_index=True, max_length=64, unique=True),
        ),
        migrations.AlterField(
            model_name="doorlock",
            name="uuid",
            field=models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, unique=True),
        ),
        migrations.AlterField(
            model_name="doorlock",
            name="device_id",
            field=models.CharField(blank=True, db_index=True, max_length=255),
        ),
        migrations.CreateModel(
            name="AccessLog",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("access_method", models.CharField(choices=[("card", "Card"), ("code", "Code"), ("remote", "Remote"), ("manual", "Manual")], max_length=20)),
                ("access_time", models.DateTimeField(auto_now_add=True)),
                ("success", models.BooleanField(default=False)),
                ("error_message", models.TextField(blank=True)),
                ("ip_address", models.GenericIPAddressField(blank=True, null=True)),
                ("lock", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="access_logs", to="door_locks.doorlock")),
                ("user", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="lock_access_logs", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "db_table": "door_locks_accesslog",
                "ordering": ["-access_time"],
            },
        ),
    ]
