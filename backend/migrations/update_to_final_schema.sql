-- =============================================================================
-- Skyline Room Booking — update_to_final_schema.sql
-- Target: public schema aligned with docs/Database/FinalDB.sql (PostgreSQL)
--
-- BEFORE RUNNING — BACKUP (required):
--   pg_dump -h HOST -U USER -d DBNAME -Fc -f backup_pre_final_schema_$(date +%Y%m%d).dump
--   Or plain SQL:
--   pg_dump -h HOST -U USER -d DBNAME --schema=public -f backup_pre_final_schema.sql
--
-- Apply:
--   psql -h HOST -U USER -d DBNAME -v ON_ERROR_STOP=1 -f update_to_final_schema.sql
--
-- Run on a COPY of production first. Idempotent where possible (safe re-run).
-- =============================================================================

\set ON_ERROR_STOP on

BEGIN;

-- -----------------------------------------------------------------------------
-- 1) booking → reservation
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.booking') IS NOT NULL AND to_regclass('public.reservation') IS NULL THEN
    ALTER TABLE public.booking RENAME TO reservation;
    RAISE NOTICE 'Renamed table booking → reservation';
  ELSIF to_regclass('public.bookings_booking') IS NOT NULL AND to_regclass('public.reservation') IS NULL THEN
    ALTER TABLE public.bookings_booking RENAME TO reservation;
    RAISE NOTICE 'Renamed table bookings_booking → reservation';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2) reservation — column renames (legacy spellings / names → FinalDB.sql)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.reservation') IS NULL THEN
    RAISE NOTICE 'Table reservation missing; skip column renames';
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reservation' AND column_name = 'cancellation_date'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reservation' AND column_name = 'cancelation_date'
  ) THEN
    ALTER TABLE public.reservation RENAME COLUMN cancellation_date TO cancelation_date;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reservation' AND column_name = 'cancellation_reason'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reservation' AND column_name = 'cancelation_reason'
  ) THEN
    ALTER TABLE public.reservation RENAME COLUMN cancellation_reason TO cancelation_reason;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reservation' AND column_name = 'cancellation_policy_rate'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reservation' AND column_name = 'cancelation_policy_rate'
  ) THEN
    ALTER TABLE public.reservation RENAME COLUMN cancellation_policy_rate TO cancelation_policy_rate;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reservation' AND column_name = 'total_amount'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reservation' AND column_name = 'total_payment'
  ) THEN
    ALTER TABLE public.reservation RENAME COLUMN total_amount TO total_payment;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reservation' AND column_name = 'amount_paid'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reservation' AND column_name = 'actually_paid'
  ) THEN
    ALTER TABLE public.reservation RENAME COLUMN amount_paid TO actually_paid;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3) transactions_log — booking_id → reservation_id (FK target reservation)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.transactions_log') IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'transactions_log' AND column_name = 'booking_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'transactions_log' AND column_name = 'reservation_id'
  ) THEN
    ALTER TABLE public.transactions_log RENAME COLUMN booking_id TO reservation_id;
    RAISE NOTICE 'Renamed transactions_log.booking_id → reservation_id';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4) Junction room_amenity — drop surrogate id / extra columns; composite PK
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.room_amenity') IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'room_amenity' AND column_name = 'id'
  ) THEN
    CREATE TABLE public._room_amenity_new (
      room_id INTEGER NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
      amenity_id INTEGER NOT NULL REFERENCES public.amenity(id) ON DELETE CASCADE,
      PRIMARY KEY (room_id, amenity_id)
    );
    INSERT INTO public._room_amenity_new (room_id, amenity_id)
    SELECT DISTINCT ra.room_id, ra.amenity_id FROM public.room_amenity ra
    WHERE ra.room_id IS NOT NULL AND ra.amenity_id IS NOT NULL
    ON CONFLICT DO NOTHING;
    DROP TABLE public.room_amenity CASCADE;
    ALTER TABLE public._room_amenity_new RENAME TO room_amenity;
    RAISE NOTICE 'Rebuilt room_amenity as composite PK (room_id, amenity_id)';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5) Junction room_platform — remove columns other than room_id, platform_id, price_usd
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.room_platform') IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'room_platform'
      AND column_name NOT IN ('room_id', 'platform_id', 'price_usd')
  ) OR EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'room_platform' AND column_name = 'id'
  ) THEN
    CREATE TABLE public._room_platform_new (
      room_id INTEGER NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
      platform_id INTEGER NOT NULL REFERENCES public.platform(id) ON DELETE CASCADE,
      price_usd NUMERIC(10,2) NOT NULL,
      PRIMARY KEY (room_id, platform_id)
    );
    INSERT INTO public._room_platform_new (room_id, platform_id, price_usd)
    SELECT DISTINCT ON (rp.room_id, rp.platform_id)
      rp.room_id,
      rp.platform_id,
      COALESCE(rp.price_usd, 0)::NUMERIC(10,2)
    FROM public.room_platform rp
    WHERE rp.room_id IS NOT NULL AND rp.platform_id IS NOT NULL
    ORDER BY rp.room_id, rp.platform_id;
    DROP TABLE public.room_platform CASCADE;
    ALTER TABLE public._room_platform_new RENAME TO room_platform;
    RAISE NOTICE 'Rebuilt room_platform (room_id, platform_id, price_usd)';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 6) Foreign keys (add if missing) — reservation
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.reservation') IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    WHERE t.relname = 'reservation' AND c.conname = 'reservation_user_id_fkey'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reservation' AND column_name = 'user_id'
  ) THEN
    ALTER TABLE public.reservation
      ADD CONSTRAINT reservation_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c JOIN pg_class t ON c.conrelid = t.oid
    WHERE t.relname = 'reservation' AND c.conname = 'reservation_room_id_fkey'
  ) THEN
    ALTER TABLE public.reservation
      ADD CONSTRAINT reservation_room_id_fkey
      FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c JOIN pg_class t ON c.conrelid = t.oid
    WHERE t.relname = 'reservation' AND c.conname = 'reservation_platform_id_fkey'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reservation' AND column_name = 'platform_id'
  ) THEN
    ALTER TABLE public.reservation
      ADD CONSTRAINT reservation_platform_id_fkey
      FOREIGN KEY (platform_id) REFERENCES public.platform(id) ON DELETE SET NULL;
  END IF;
END $$;

-- transactions_log → reservation
DO $$
BEGIN
  IF to_regclass('public.transactions_log') IS NULL THEN
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c JOIN pg_class t ON c.conrelid = t.oid
    WHERE t.relname = 'transactions_log' AND c.conname = 'transactions_log_reservation_id_fkey'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'transactions_log' AND column_name = 'reservation_id'
  ) THEN
    ALTER TABLE public.transactions_log
      ADD CONSTRAINT transactions_log_reservation_id_fkey
      FOREIGN KEY (reservation_id) REFERENCES public.reservation(id) ON DELETE SET NULL;
  END IF;
END $$;

-- users → user_type
DO $$
BEGIN
  IF to_regclass('public.users') IS NULL THEN
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c JOIN pg_class t ON c.conrelid = t.oid
    WHERE t.relname = 'users' AND c.conname = 'users_user_type_id_fkey'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_user_type_id_fkey
      FOREIGN KEY (user_type_id) REFERENCES public.user_type(id) ON DELETE SET NULL;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 7) Indexes (FinalDB.sql names; IF NOT EXISTS)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_users_user_type ON public.users(user_type_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_rooms_room_type ON public.rooms(room_type_id);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON public.rooms(status);
CREATE INDEX IF NOT EXISTS idx_room_amenity_room ON public.room_amenity(room_id);
CREATE INDEX IF NOT EXISTS idx_room_amenity_amenity ON public.room_amenity(amenity_id);
CREATE INDEX IF NOT EXISTS idx_room_platform_room ON public.room_platform(room_id);
CREATE INDEX IF NOT EXISTS idx_room_platform_platform ON public.room_platform(platform_id);
CREATE INDEX IF NOT EXISTS idx_reservation_user ON public.reservation(user_id);
CREATE INDEX IF NOT EXISTS idx_reservation_room ON public.reservation(room_id);
CREATE INDEX IF NOT EXISTS idx_reservation_platform ON public.reservation(platform_id);
CREATE INDEX IF NOT EXISTS idx_reservation_dates ON public.reservation(check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_transactions_log_reservation ON public.transactions_log(reservation_id);
CREATE INDEX IF NOT EXISTS idx_door_lock_room ON public.door_lock(room_id);
CREATE INDEX IF NOT EXISTS idx_access_log_lock ON public.access_log(lock_id);
CREATE INDEX IF NOT EXISTS idx_access_log_user ON public.access_log(user_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_schedule_room ON public.maintenance_schedule(room_id);

-- Optional: align with FinalDB name if Django created idx_txn_log_reservation only
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_txn_log_reservation'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_transactions_log_reservation'
  ) THEN
    ALTER INDEX public.idx_txn_log_reservation RENAME TO idx_transactions_log_reservation;
  END IF;
END $$;

COMMIT;

-- =============================================================================
-- After SQL: run Django migrations (includes apps.core data migration):
--   python manage.py migrate
-- Then verify:
--   python scripts/verify_schema.py
-- =============================================================================
