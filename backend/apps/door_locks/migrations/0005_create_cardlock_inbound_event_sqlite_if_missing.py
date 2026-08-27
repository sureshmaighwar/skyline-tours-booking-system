"""
Create ``door_locks_cardlockinboundevent`` on SQLite.

0002 creates this table on PostgreSQL only. Ingest tests insert into
``CardLockInboundEvent`` (``managed = False``), so the physical table must exist.

Idempotent: CREATE TABLE IF NOT EXISTS. Aligned with 0002 DDL and indexes.
"""
from django.db import migrations

SQLITE_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS door_locks_cardlockinboundevent (
        id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
        created_at datetime NOT NULL,
        hotel_id varchar(64) NOT NULL,
        device_id varchar(128) NOT NULL,
        source varchar(64) NOT NULL DEFAULT '',
        source_table varchar(64) NOT NULL,
        source_key varchar(255) NOT NULL,
        event_type varchar(64) NOT NULL,
        event_time datetime NULL,
        data text NOT NULL DEFAULT '{}',
        remote_ip varchar(45) NOT NULL DEFAULT ''
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS door_locks_cli_created_at
    ON door_locks_cardlockinboundevent (created_at)
    """,
    """
    CREATE INDEX IF NOT EXISTS door_locks_cli_hotel_id
    ON door_locks_cardlockinboundevent (hotel_id)
    """,
    """
    CREATE INDEX IF NOT EXISTS door_locks_cli_device_id
    ON door_locks_cardlockinboundevent (device_id)
    """,
    """
    CREATE INDEX IF NOT EXISTS door_locks_cli_source_table
    ON door_locks_cardlockinboundevent (source_table)
    """,
    """
    CREATE INDEX IF NOT EXISTS door_locks_cli_event_type
    ON door_locks_cardlockinboundevent (event_type)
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
        ("door_locks", "0004_create_lock_tables_sqlite_if_missing"),
    ]

    operations = [
        migrations.RunPython(_apply_sqlite, _noop_reverse),
    ]
