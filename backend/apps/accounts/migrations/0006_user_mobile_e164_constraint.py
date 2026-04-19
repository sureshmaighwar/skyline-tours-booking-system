# PostgreSQL: enforce E.164 with leading +. Non-conforming values are set to NULL.

from django.db import migrations


def forwards(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    with schema_editor.connection.cursor() as cursor:
        cursor.execute(
            r"""
            UPDATE users SET mobile = NULL
            WHERE mobile IS NOT NULL
              AND mobile != ''
              AND mobile !~ '^\+[0-9]{10,15}$'
            """
        )
        cursor.execute("ALTER TABLE users DROP CONSTRAINT IF EXISTS users_mobile_check")
        cursor.execute(
            r"""
            ALTER TABLE users ADD CONSTRAINT users_mobile_check
            CHECK (mobile IS NULL OR mobile ~ '^\+[0-9]{10,15}$')
            """
        )


def backwards(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    with schema_editor.connection.cursor() as cursor:
        cursor.execute("ALTER TABLE users DROP CONSTRAINT IF EXISTS users_mobile_check")
        cursor.execute(
            r"""
            ALTER TABLE users ADD CONSTRAINT users_mobile_check
            CHECK (mobile IS NULL OR mobile ~ '^\+?[0-9]{10,15}$')
            """
        )


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0005_normalize_user_phones_e164"),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
    ]
