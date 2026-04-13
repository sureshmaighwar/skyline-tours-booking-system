-- =============================================================================
-- Stayline — FULL reset of schema public (all tables, views, sequences, etc.)
--
-- Use when you need to "clean everything" in public — e.g. pgAdmin shows 51 tables
-- (Stayline + Django + django-allauth + …). This is stronger than drop_old_tables.sql.
--
-- WARNING
--   • Run a backup first (prompt_01). This is destructive and cannot be undone.
--   • Drops ALL objects in public (including django_migrations, auth_*, account_*).
--   • After this: recreate extensions if your DB used them in public (e.g. postgis),
--     then: python manage.py migrate
--
-- Choose the DATABASE name explicitly (skyline_booking vs skyline_new_system):
--   psql -U postgres -d skyline_new_system -v ON_ERROR_STOP=1 -f wipe_public_schema.sql
--   psql -U postgres -d skyline_booking  -v ON_ERROR_STOP=1 -f wipe_public_schema.sql
--
-- Path hint: run psql from the folder that contains this file:
--   cd .../skyline_booking/backend/scripts
--   psql -U postgres -d YOUR_DB -v ON_ERROR_STOP=1 -f wipe_public_schema.sql
-- =============================================================================

BEGIN;

DROP SCHEMA IF EXISTS public CASCADE;

CREATE SCHEMA public;

-- Restore default privileges (typical single-user / dev setups)
GRANT ALL ON SCHEMA public TO postgres;
GRANT ALL ON SCHEMA public TO PUBLIC;

COMMENT ON SCHEMA public IS 'standard public schema';

COMMIT;

-- Works in pgAdmin and psql (no backslash commands)
SELECT 'public schema recreated empty. Re-run CREATE EXTENSION if needed, then: python manage.py migrate' AS status;
