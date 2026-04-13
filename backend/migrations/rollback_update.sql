-- =============================================================================
-- Skyline Room Booking — rollback_update.sql (PostgreSQL, best-effort)
--
-- Prefer restoring from the backup taken BEFORE update_to_final_schema.sql:
--   pg_restore -h HOST -U USER -d DBNAME --clean backup_pre_final_schema_YYYYMMDD.dump
--
-- This script only reverses renames that update_to_final_schema.sql performs when
-- those objects still match the post-migration state. It does NOT restore dropped
-- junction columns or merged duplicate rows. Validate with a dump diff after use.
--
--   psql -h HOST -U USER -d DBNAME -v ON_ERROR_STOP=1 -f rollback_update.sql
-- =============================================================================

\set ON_ERROR_STOP on

BEGIN;

-- reservation → booking (only if reservation exists and booking does not)
DO $$
BEGIN
  IF to_regclass('public.reservation') IS NOT NULL AND to_regclass('public.booking') IS NULL THEN
    ALTER TABLE public.reservation RENAME TO booking;
    RAISE NOTICE 'Renamed table reservation → booking';
  END IF;
END $$;

-- Column renames back (FinalDB → common legacy names)
DO $$
BEGIN
  IF to_regclass('public.booking') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'booking' AND column_name = 'cancelation_date'
    ) AND NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'booking' AND column_name = 'cancellation_date'
    ) THEN
      ALTER TABLE public.booking RENAME COLUMN cancelation_date TO cancellation_date;
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'booking' AND column_name = 'cancelation_reason'
    ) AND NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'booking' AND column_name = 'cancellation_reason'
    ) THEN
      ALTER TABLE public.booking RENAME COLUMN cancelation_reason TO cancellation_reason;
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'booking' AND column_name = 'cancelation_policy_rate'
    ) AND NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'booking' AND column_name = 'cancellation_policy_rate'
    ) THEN
      ALTER TABLE public.booking RENAME COLUMN cancelation_policy_rate TO cancellation_policy_rate;
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'booking' AND column_name = 'total_payment'
    ) AND NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'booking' AND column_name = 'total_amount'
    ) THEN
      ALTER TABLE public.booking RENAME COLUMN total_payment TO total_amount;
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'booking' AND column_name = 'actually_paid'
    ) AND NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'booking' AND column_name = 'amount_paid'
    ) THEN
      ALTER TABLE public.booking RENAME COLUMN actually_paid TO amount_paid;
    END IF;
  END IF;
END $$;

-- transactions_log reservation_id → booking_id
DO $$
BEGIN
  IF to_regclass('public.transactions_log') IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'transactions_log' AND column_name = 'reservation_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'transactions_log' AND column_name = 'booking_id'
  ) THEN
    ALTER TABLE public.transactions_log RENAME COLUMN reservation_id TO booking_id;
  END IF;
END $$;

-- Rename index back (if forward migration renamed it)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_transactions_log_reservation'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_txn_log_reservation'
  ) THEN
    ALTER INDEX public.idx_transactions_log_reservation RENAME TO idx_txn_log_reservation;
  END IF;
END $$;

COMMIT;

-- =============================================================================
-- Reverse Django migration (optional, loses data migration side effects):
--   python manage.py migrate core zero
-- Full restore: use pg_restore from backup.
-- =============================================================================
