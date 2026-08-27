"""
Create ``maintenance_schedule`` on SQLite.

0001_initial registers ``MaintenanceSchedule`` with ``managed = False`` and
``database_operations=[]``, so no physical table is created. API list/count
queries need the table (see FinalDB.sql).

PostgreSQL: production DBs typically load schema from SQL; this migration is a
no-op outside SQLite.
"""
from django.db import migrations

SQLITE_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS maintenance_schedule (
        id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
        room_id bigint NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        scheduled_by_id bigint NULL REFERENCES users(id) ON DELETE SET NULL,
        start_datetime datetime NOT NULL,
        end_datetime datetime NOT NULL,
        maintenance_type varchar(50) NOT NULL DEFAULT '',
        status varchar(20) NOT NULL DEFAULT 'scheduled',
        notes text NOT NULL DEFAULT ''
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_maintenance_schedule_room
    ON maintenance_schedule (room_id)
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
        ("maintenance", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(_apply_sqlite, _noop_reverse),
    ]
