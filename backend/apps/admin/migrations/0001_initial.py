import uuid
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name="SystemHealthLog",
                    fields=[
                        ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                        ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                        (
                            "subsystem",
                            models.CharField(
                                choices=[
                                    ("db", "Database"),
                                    ("redis", "Redis"),
                                    ("celery", "Celery"),
                                    ("email", "Email"),
                                    ("payment", "Payment"),
                                    ("api", "API"),
                                    ("auth", "Auth"),
                                    ("rooms", "Rooms"),
                                    ("bookings", "Bookings"),
                                    ("general", "General"),
                                ],
                                db_index=True,
                                default="general",
                                max_length=32,
                            ),
                        ),
                        (
                            "status",
                            models.CharField(
                                choices=[
                                    ("healthy", "Healthy"),
                                    ("degraded", "Degraded"),
                                    ("offline", "Offline"),
                                ],
                                default="healthy",
                                max_length=16,
                            ),
                        ),
                        ("latency_ms", models.PositiveIntegerField(blank=True, null=True)),
                        (
                            "severity",
                            models.CharField(
                                choices=[
                                    ("info", "Info"),
                                    ("warning", "Warning"),
                                    ("error", "Error"),
                                    ("critical", "Critical"),
                                ],
                                db_index=True,
                                default="info",
                                max_length=16,
                            ),
                        ),
                        ("module", models.CharField(blank=True, db_index=True, max_length=64)),
                        ("message", models.TextField()),
                        ("error_message", models.TextField(blank=True)),
                        ("stack_trace", models.TextField(blank=True)),
                        ("user_id", models.CharField(blank=True, max_length=64)),
                        ("action_taken", models.CharField(blank=True, max_length=255)),
                    ],
                    options={
                        "db_table": "admin_system_health_log",
                        "managed": False,
                        "ordering": ["-created_at"],
                    },
                ),
                migrations.CreateModel(
                    name="SystemAlert",
                    fields=[
                        ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                        ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                        ("updated_at", models.DateTimeField(auto_now=True)),
                        ("title", models.CharField(max_length=255)),
                        ("detail", models.TextField(blank=True)),
                        (
                            "severity",
                            models.CharField(
                                choices=[
                                    ("info", "Info"),
                                    ("warning", "Warning"),
                                    ("error", "Error"),
                                    ("critical", "Critical"),
                                ],
                                db_index=True,
                                default="error",
                                max_length=16,
                            ),
                        ),
                        (
                            "subsystem",
                            models.CharField(
                                choices=[
                                    ("api", "API"),
                                    ("auth", "Auth"),
                                    ("redis", "Redis"),
                                    ("db", "Database"),
                                    ("general", "General"),
                                ],
                                default="general",
                                max_length=32,
                            ),
                        ),
                        ("dedupe_key", models.CharField(db_index=True, max_length=128, unique=True)),
                        ("acknowledged", models.BooleanField(default=False)),
                        ("acknowledged_at", models.DateTimeField(blank=True, null=True)),
                        ("resolved", models.BooleanField(db_index=True, default=False)),
                        ("resolved_at", models.DateTimeField(blank=True, null=True)),
                        ("auto_expires_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                    ],
                    options={
                        "db_table": "admin_system_alert",
                        "managed": False,
                        "ordering": ["-created_at"],
                    },
                ),
            ],
            database_operations=[],
        ),
    ]
