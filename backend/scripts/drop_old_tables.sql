-- =============================================================================
-- Stayline — drop application tables before schema reload (prompt_02)
--
-- Prerequisites: backup completed (see backup_old_database.sh / prompt_01).
--
-- This script:
--   • Drops ONLY public schema tables used by Stayline apps (FinalDB + db_table names).
--   • Does NOT drop the database.
--   • Preserves Django framework tables: django_migrations, django_content_type,
--     django_session, auth_*, etc. (anything managed by Django that you still need
--     for migrate — see notes below).
--
-- After a full table wipe you typically run migrations again; django_migrations may
-- still list old applied migrations while tables are missing — use team runbook:
--   python manage.py migrate   (or reset migrations strategy as planned).
--
-- Usage (pick DB name: skyline_booking, skyline_new_system, …):
--   cd .../backend/scripts
--   psql -U postgres -d skyline_booking -v ON_ERROR_STOP=1 -f drop_old_tables.sql
-- From repo root:
--   psql -U postgres -d skyline_booking -v ON_ERROR_STOP=1 -f skyline_booking/backend/scripts/drop_old_tables.sql
-- Full wipe of everything in public (all 51+ tables): see wipe_public_schema.sql
-- =============================================================================

BEGIN;

SET lock_timeout = '30s';
SET statement_timeout = '0';

-- -----------------------------------------------------------------------------
-- Dependent / leaf tables first (FK order), then parents. CASCADE absorbs
-- constraints; explicit order avoids surprises on older PostgreSQL versions.
-- -----------------------------------------------------------------------------

-- Door locks (access_log → door_lock → rooms)
DROP TABLE IF EXISTS public.access_log CASCADE;
DROP TABLE IF EXISTS public.door_lock CASCADE;
DROP TABLE IF EXISTS public.door_locks_cardlockinboundevent CASCADE;

-- Payments & booking satellites (reference reservation)
DROP TABLE IF EXISTS public.gateway_payments CASCADE;
DROP TABLE IF EXISTS public.payments_payment CASCADE;
DROP TABLE IF EXISTS public.transactions_log CASCADE;
DROP TABLE IF EXISTS public.bookings_review CASCADE;
DROP TABLE IF EXISTS public.booking_holds CASCADE;
DROP TABLE IF EXISTS public.bookings_bookinghold CASCADE;

-- Maintenance (rooms, users)
DROP TABLE IF EXISTS public.maintenance_schedule CASCADE;

-- Core booking
DROP TABLE IF EXISTS public.reservation CASCADE;

-- Room junctions & rooms
DROP TABLE IF EXISTS public.room_platform CASCADE;
DROP TABLE IF EXISTS public.room_amenity CASCADE;
DROP TABLE IF EXISTS public.rooms CASCADE;

DROP TABLE IF EXISTS public.amenity CASCADE;
DROP TABLE IF EXISTS public.room_type CASCADE;
DROP TABLE IF EXISTS public.platform CASCADE;
DROP TABLE IF EXISTS public.cancelation_reason CASCADE;

-- Lookup tables used by transactions_log (safe after transactions_log gone)
DROP TABLE IF EXISTS public.transaction_type CASCADE;
DROP TABLE IF EXISTS public.transaction_source CASCADE;

-- Admin / contact apps (no FK to core booking graph)
DROP TABLE IF EXISTS public.admin_system_health_log CASCADE;
DROP TABLE IF EXISTS public.admin_system_alert CASCADE;
DROP TABLE IF EXISTS public.contact_submission CASCADE;
DROP TABLE IF EXISTS public.contact_faq CASCADE;

-- Account token tables (→ users)
DROP TABLE IF EXISTS public.accounts_emailverificationtoken CASCADE;
DROP TABLE IF EXISTS public.accounts_passwordresettoken CASCADE;

-- Users last (after dependents)
DROP TABLE IF EXISTS public.users CASCADE;
DROP TABLE IF EXISTS public.user_type CASCADE;

-- -----------------------------------------------------------------------------
-- Optional legacy names from older / alternate schemas (harmless if absent)
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS public.room_images CASCADE;
DROP TABLE IF EXISTS public.buildings CASCADE;
DROP TABLE IF EXISTS public.room_status CASCADE;
DROP TABLE IF EXISTS public.cancelation_reasons CASCADE;

COMMIT;

-- =============================================================================
-- Verification — remaining user tables in public (should be none except django_*)
-- =============================================================================
-- Expect: only django_*, auth_*, sessions, etc. No Stayline domain tables.
-- If you still see Stayline names, re-run the DROP for that name or investigate FKs.

SELECT tablename
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- Narrow view: application-typed tables excluding common Django/auth prefixes
SELECT tablename AS remaining_app_like_tables
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename NOT LIKE 'django\_%' ESCAPE '\'
  AND tablename NOT LIKE 'auth\_%' ESCAPE '\'
ORDER BY tablename;

-- Sequences left in public (SERIAL/identity cleanup is usually tied to dropped tables)
SELECT sequencename
FROM pg_sequences
WHERE schemaname = 'public'
ORDER BY sequencename;
