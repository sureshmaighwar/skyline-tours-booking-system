"""
Create ``amenity`` and ``room_amenity`` on SQLite.

0001_initial registers these models with ``managed = False`` inside
``SeparateDatabaseAndState`` (``database_operations=[]``), so no DDL ran.
Tests and code that insert into ``amenity`` need physical tables.

Column layout matches ``apps.rooms.models`` (``room_amenity`` uses surrogate ``id``).
"""
from django.db import migrations

SQLITE_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS amenity (
        id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
        name varchar(100) NOT NULL,
        description text NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS room_amenity (
        id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
        room_id bigint NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        amenity_id integer NOT NULL REFERENCES amenity(id) ON DELETE CASCADE
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_room_amenity_room ON room_amenity (room_id)
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_room_amenity_amenity ON room_amenity (amenity_id)
    """,
]


def _apply_sqlite(apps, schema_editor):
    if schema_editor.connection.vendor != "sqlite":
        return
    for raw in SQLITE_STATEMENTS:
        stmt = raw.strip()
        if stmt:
            schema_editor.execute(stmt)


def _noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("rooms", "0004_fix_rooms_id_sequence_postgresql"),
    ]

    operations = [
        migrations.RunPython(_apply_sqlite, _noop_reverse),
    ]
