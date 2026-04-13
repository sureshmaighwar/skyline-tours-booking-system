"""
Physical tables for SQLite (tests / in-memory DB).

Production PostgreSQL uses new_schema / external DDL; accounts.0001 uses
SeparateDatabaseAndState with empty database_operations, so ``users`` is not
created by Django on Postgres. For ``manage.py test`` with SQLite, we must
create ``user_types`` and ``users`` before FK-dependent models in 0001.
"""

from django.db import migrations


def _bootstrap_sqlite(apps, schema_editor):
    conn = schema_editor.connection
    if conn.vendor != "sqlite":
        return
    with conn.cursor() as cursor:
        cursor.execute(
            'SELECT 1 FROM sqlite_master WHERE type="table" AND name="users"'
        )
        if cursor.fetchone():
            return
    # Boolean columns as INTEGER for SQLite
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

    operations = [
        migrations.RunPython(_bootstrap_sqlite, _noop_reverse),
    ]
