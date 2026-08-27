"""
Create physical ``door_lock`` and ``access_log`` on SQLite.

0002 runs PostgreSQL DDL only; pytest uses SQLite (settings_test). Models are
``managed = False`` but Django still follows reverse relations on delete (e.g.
``user.delete()`` updates ``access_log.user_id``), which requires the tables to
exist.

Idempotent: CREATE TABLE IF NOT EXISTS. Columns match 0002 + 0003 (MDB fields).

See 0005 for ``door_locks_cardlockinboundevent`` (CardLock ingest).
"""
from django.db import migrations

SQLITE_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS door_lock (
        id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
        room_id bigint NOT NULL UNIQUE REFERENCES rooms(id) ON DELETE CASCADE,
        lock_serial_number varchar(100) UNIQUE,
        card_id varchar(255) NOT NULL DEFAULT '',
        access_code varchar(50) NOT NULL DEFAULT '',
        last_accessed datetime NULL,
        status varchar(20) NOT NULL DEFAULT 'active',
        battery_level integer NULL,
        firmware_version varchar(50) NOT NULL DEFAULT '',
        card_holder varchar(255) NOT NULL DEFAULT '',
        mdb_card_status varchar(100) NOT NULL DEFAULT '',
        room_status_mdb varchar(64) NOT NULL DEFAULT ''
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_door_lock_room ON door_lock (room_id)
    """,
    """
    CREATE TABLE IF NOT EXISTS access_log (
        id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
        lock_id integer NOT NULL REFERENCES door_lock(id) ON DELETE CASCADE,
        user_id bigint NULL REFERENCES users(id) ON DELETE SET NULL,
        access_time datetime NOT NULL,
        access_method varchar(50) NOT NULL DEFAULT '',
        success boolean NULL,
        error_message text NOT NULL DEFAULT ''
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_access_log_lock ON access_log (lock_id)
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_access_log_user ON access_log (user_id)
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
        ("door_locks", "0003_door_lock_mdb_metadata"),
        ("rooms", "0001_initial"),
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(_apply_sqlite, _noop_reverse),
    ]
