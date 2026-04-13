# Generated manually for OAuthLoginLog

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("accounts", "0003_user_auth_provider"),
    ]

    operations = [
        migrations.CreateModel(
            name="OAuthLoginLog",
            fields=[
                ("id", models.BigAutoField(primary_key=True, serialize=False)),
                ("provider", models.CharField(max_length=20)),
                ("ip_address", models.GenericIPAddressField(blank=True, null=True)),
                ("user_agent", models.TextField(blank=True, null=True)),
                ("success", models.BooleanField(default=False)),
                ("error_message", models.TextField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "user",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="oauth_login_logs",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "db_table": "oauth_login_logs",
            },
        ),
        migrations.AddIndex(
            model_name="oauthloginlog",
            index=models.Index(fields=["user", "created_at"], name="oauth_login_user_created_idx"),
        ),
        migrations.AddIndex(
            model_name="oauthloginlog",
            index=models.Index(
                fields=["provider", "success", "created_at"],
                name="oauth_login_prv_succ_c_idx",
            ),
        ),
    ]
