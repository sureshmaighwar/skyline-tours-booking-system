import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


def _bootstrap_sqlite(apps, schema_editor):
    """Create physical user tables on SQLite before state-only User model (tests). No-op on PostgreSQL."""
    conn = schema_editor.connection
    if conn.vendor != "sqlite":
        return
    with conn.cursor() as cursor:
        cursor.execute(
            'SELECT 1 FROM sqlite_master WHERE type="table" AND name="users"'
        )
        if cursor.fetchone():
            return
    schema_editor.execute(
        """
        CREATE TABLE IF NOT EXISTS "user_types" (
            "id" integer NOT NULL PRIMARY KEY AUTOINCREMENT,
            "type" varchar(50) NOT NULL UNIQUE
        );
        """
    )
    schema_editor.execute(
        """
        CREATE TABLE IF NOT EXISTS "users" (
            "id" integer NOT NULL PRIMARY KEY AUTOINCREMENT,
            "username" varchar(150) NOT NULL UNIQUE,
            "email" varchar(255) NOT NULL UNIQUE,
            "password_hash" varchar(128) NOT NULL DEFAULT '',
            "firstname" varchar(100) NOT NULL DEFAULT '',
            "middlename" varchar(100) NULL,
            "lastname" varchar(100) NOT NULL DEFAULT '',
            "nationality" varchar(100) NULL,
            "preferred_language" varchar(10) NOT NULL DEFAULT 'en',
            "mobile" varchar(20) NULL,
            "creationdate" datetime NOT NULL,
            "is_active" integer NOT NULL DEFAULT 1,
            "is_verified" integer NOT NULL DEFAULT 0,
            "user_type_id" bigint NULL REFERENCES "user_types" ("id") DEFERRABLE INITIALLY DEFERRED
        );
        """
    )


def _noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    initial = True

    dependencies = []
    # swappable_dependency() in third-party apps targets ("accounts", "__first__") only — User exists in
    # state after this migration, not after 0000. Without run_before, social_django / allauth / simplejwt
    # 0001_initial can apply first and fail with "Related model 'accounts.user' cannot be resolved".
    run_before = [
        ("account", "0001_initial"),
        ("socialaccount", "0001_initial"),
        ("social_django", "0001_initial"),
        ("token_blacklist", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(_bootstrap_sqlite, _noop_reverse),
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name="UserType",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        ("type", models.CharField(max_length=50, unique=True)),
                    ],
                    options={"db_table": "user_types"},
                ),
                migrations.CreateModel(
                    name="User",
                    fields=[
                        ("id", models.BigAutoField(primary_key=True, serialize=False)),
                        ("username", models.CharField(max_length=150, unique=True)),
                        ("email", models.EmailField(max_length=255, unique=True)),
                        ("password_hash", models.CharField(max_length=128)),
                        (
                            "first_name",
                            models.CharField(db_column="firstname", default="", max_length=100),
                        ),
                        (
                            "middle_name",
                            models.CharField(
                                blank=True,
                                db_column="middlename",
                                max_length=100,
                                null=True,
                            ),
                        ),
                        (
                            "last_name",
                            models.CharField(db_column="lastname", default="", max_length=100),
                        ),
                        ("nationality", models.CharField(blank=True, max_length=100, null=True)),
                        ("preferred_language", models.CharField(default="en", max_length=10)),
                        (
                            "phone",
                            models.CharField(
                                blank=True,
                                db_column="mobile",
                                max_length=20,
                                null=True,
                            ),
                        ),
                        (
                            "created_at",
                            models.DateTimeField(auto_now_add=True, db_column="creationdate"),
                        ),
                        ("is_active", models.BooleanField(default=True)),
                        ("is_verified", models.BooleanField(default=False)),
                        (
                            "user_type",
                            models.ForeignKey(
                                blank=True,
                                db_column="user_type_id",
                                null=True,
                                on_delete=django.db.models.deletion.SET_NULL,
                                related_name="users",
                                to="accounts.usertype",
                            ),
                        ),
                    ],
                    options={
                        "verbose_name": "User",
                        "verbose_name_plural": "Users",
                        "db_table": "users",
                    },
                ),
            ],
            database_operations=[],
        ),
        migrations.CreateModel(
            name="EmailVerificationToken",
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
                ("token", models.CharField(db_index=True, max_length=64, unique=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "user",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="email_verification_token",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={"db_table": "accounts_emailverificationtoken"},
        ),
        migrations.CreateModel(
            name="PasswordResetToken",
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
                ("token", models.CharField(db_index=True, max_length=64, unique=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("used", models.BooleanField(default=False)),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="password_reset_tokens",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={"db_table": "accounts_passwordresettoken"},
        ),
    ]
