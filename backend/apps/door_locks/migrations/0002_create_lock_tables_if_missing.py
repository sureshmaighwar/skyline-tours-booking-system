"""
Create physical PostgreSQL tables for door locks.

0001_initial used SeparateDatabaseAndState with database_operations=[] because models
were ``managed = False`` (FinalDB / legacy). Many dev DBs never ran FinalDB.sql, so
``door_lock`` / ``access_log`` were missing and CardLock sync failed.

This migration is idempotent (IF NOT EXISTS).
"""
from django.db import migrations

# Aligned with docs/Database/FinalDB.sql and apps.door_locks.models.
SQL = """
CREATE TABLE IF NOT EXISTS public.door_lock (
    id SERIAL PRIMARY KEY,
    room_id BIGINT NOT NULL UNIQUE REFERENCES public.rooms(id) ON DELETE CASCADE,
    lock_serial_number VARCHAR(100) UNIQUE,
    card_id VARCHAR(255) NOT NULL DEFAULT '',
    access_code VARCHAR(50) NOT NULL DEFAULT '',
    last_accessed TIMESTAMP NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    battery_level INTEGER NULL,
    firmware_version VARCHAR(50) NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_door_lock_room ON public.door_lock(room_id);

CREATE TABLE IF NOT EXISTS public.access_log (
    id SERIAL PRIMARY KEY,
    lock_id INTEGER NOT NULL REFERENCES public.door_lock(id) ON DELETE CASCADE,
    user_id BIGINT NULL REFERENCES public.users(id) ON DELETE SET NULL,
    access_time TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    access_method VARCHAR(50) NOT NULL DEFAULT '',
    success BOOLEAN NULL,
    error_message TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_access_log_lock ON public.access_log(lock_id);
CREATE INDEX IF NOT EXISTS idx_access_log_user ON public.access_log(user_id);

CREATE TABLE IF NOT EXISTS public.door_locks_cardlockinboundevent (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    hotel_id VARCHAR(64) NOT NULL,
    device_id VARCHAR(128) NOT NULL,
    source VARCHAR(64) NOT NULL DEFAULT '',
    source_table VARCHAR(64) NOT NULL,
    source_key VARCHAR(255) NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    event_time TIMESTAMPTZ NULL,
    data JSONB NOT NULL DEFAULT '{}',
    remote_ip VARCHAR(45) NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS door_locks_cli_created_at
    ON public.door_locks_cardlockinboundevent (created_at);
CREATE INDEX IF NOT EXISTS door_locks_cli_hotel_id
    ON public.door_locks_cardlockinboundevent (hotel_id);
CREATE INDEX IF NOT EXISTS door_locks_cli_device_id
    ON public.door_locks_cardlockinboundevent (device_id);
CREATE INDEX IF NOT EXISTS door_locks_cli_source_table
    ON public.door_locks_cardlockinboundevent (source_table);
CREATE INDEX IF NOT EXISTS door_locks_cli_event_type
    ON public.door_locks_cardlockinboundevent (event_type);
"""


class Migration(migrations.Migration):

    dependencies = [
        ("door_locks", "0001_initial"),
        ("rooms", "0001_initial"),
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.RunSQL(
            sql=SQL,
            reverse_sql=migrations.RunSQL.noop,
        ),
    ]
