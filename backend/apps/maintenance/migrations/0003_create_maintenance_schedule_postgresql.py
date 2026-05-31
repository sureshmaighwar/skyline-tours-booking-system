"""
Create ``maintenance_schedule`` on PostgreSQL when missing.

0002 only creates the table on SQLite. Dev/prod PostgreSQL DBs that skipped
FinalDB.sql need this table before room delete (CASCADE from MaintenanceSchedule).
"""
from django.db import migrations

POSTGRESQL_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS maintenance_schedule (
        id SERIAL PRIMARY KEY,
        room_id BIGINT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        scheduled_by_id BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
        start_datetime TIMESTAMP NOT NULL,
        end_datetime TIMESTAMP NOT NULL,
        maintenance_type VARCHAR(50) NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'scheduled',
        notes TEXT NOT NULL DEFAULT ''
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_maintenance_schedule_room
    ON maintenance_schedule (room_id)
    """,
]


def _apply_postgresql(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    for raw in POSTGRESQL_STATEMENTS:
        stmt = raw.strip()
        if stmt:
            schema_editor.execute(stmt)


def _noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("maintenance", "0002_create_maintenance_schedule_sqlite_if_missing"),
        ("rooms", "0001_initial"),
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(_apply_postgresql, _noop_reverse),
    ]
