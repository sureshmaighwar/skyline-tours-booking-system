from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name="ContactSubmission",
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
                        ("name", models.CharField(max_length=255)),
                        ("email", models.EmailField(max_length=254)),
                        ("phone", models.CharField(blank=True, max_length=30)),
                        (
                            "subject",
                            models.CharField(
                                choices=[
                                    ("general", "General Inquiry"),
                                    ("booking", "Booking Question"),
                                    ("payment", "Payment Issue"),
                                    ("maintenance", "Maintenance Request"),
                                    ("complaint", "Complaint"),
                                    ("other", "Other"),
                                ],
                                default="general",
                                max_length=30,
                            ),
                        ),
                        ("message", models.TextField()),
                        ("attachment", models.FileField(blank=True, null=True, upload_to="contact_attachments/%Y/%m/")),
                        ("created_at", models.DateTimeField(auto_now_add=True)),
                        ("read_at", models.DateTimeField(blank=True, null=True)),
                    ],
                    options={
                        "db_table": "contact_submission",
                        "managed": False,
                        "ordering": ["-created_at"],
                    },
                ),
                migrations.CreateModel(
                    name="FAQ",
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
                        ("question", models.CharField(max_length=500)),
                        ("answer", models.TextField()),
                        ("category", models.CharField(blank=True, max_length=100)),
                        ("order", models.PositiveIntegerField(default=0)),
                        ("is_active", models.BooleanField(default=True)),
                        ("created_at", models.DateTimeField(auto_now_add=True)),
                        ("updated_at", models.DateTimeField(auto_now=True)),
                    ],
                    options={
                        "db_table": "contact_faq",
                        "managed": False,
                        "ordering": ["order", "id"],
                    },
                ),
            ],
            database_operations=[],
        ),
    ]
