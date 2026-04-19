"""
Create physical tables for core booking models when missing.

bookings.0001_initial used SeparateDatabaseAndState with database_operations=[] for
CancelationReason, Platform, RoomPlatform, and Reservation (legacy / FinalDB.sql workflow).
Fresh CI databases therefore had migration state but no ``reservations`` table, so
0005_ota_booking_com failed with "no such table: reservations".

Idempotent: skip tables that already exist. Runs before 0005_ota_booking_com.
"""

from django.conf import settings
from django.db import migrations


def _table_names_lower(connection) -> set[str]:
    return {n.lower() for n in connection.introspection.table_names()}


def _has_table(connection, db_table: str) -> bool:
    return db_table.lower() in _table_names_lower(connection)


def create_booking_core_tables_if_missing(apps, schema_editor):
    connection = schema_editor.connection
    if _has_table(connection, "reservations"):
        return

    CancelationReason = apps.get_model("bookings", "CancelationReason")
    Platform = apps.get_model("bookings", "Platform")
    RoomPlatform = apps.get_model("bookings", "RoomPlatform")
    Reservation = apps.get_model("bookings", "Reservation")

    for model in (CancelationReason, Platform, RoomPlatform, Reservation):
        t = model._meta.db_table
        if not _has_table(connection, t):
            schema_editor.create_model(model)


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("bookings", "0004_schema_db_column_alignment"),
        ("rooms", "0002_schema_db_column_alignment"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.RunPython(create_booking_core_tables_if_missing, noop_reverse),
    ]
