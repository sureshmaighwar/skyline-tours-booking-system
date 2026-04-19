"""
Add optional MDB-derived columns on public.door_lock (CardLock RoomInfo / CardInfo sync).

Safe for existing DBs: ADD COLUMN IF NOT EXISTS.
PostgreSQL only (same as 0002 — SQLite test DBs skip).
"""
from django.db import migrations


SQL = """
ALTER TABLE public.door_lock ADD COLUMN IF NOT EXISTS card_holder VARCHAR(255) NOT NULL DEFAULT '';
ALTER TABLE public.door_lock ADD COLUMN IF NOT EXISTS mdb_card_status VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE public.door_lock ADD COLUMN IF NOT EXISTS room_status_mdb VARCHAR(64) NOT NULL DEFAULT '';
"""


def _apply_pg_alter(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    for fragment in SQL.split(";"):
        stmt = fragment.strip()
        if stmt:
            schema_editor.execute(stmt)


def _noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("door_locks", "0002_create_lock_tables_if_missing"),
    ]

    operations = [
        migrations.RunPython(_apply_pg_alter, _noop_reverse),
    ]
