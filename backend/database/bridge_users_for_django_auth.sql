-- Optional one-time bridge: add Django auth columns to public.users (new_schema).
-- new_schema users has no password_hash / username / is_active / is_verified.
-- Run AFTER new_schema.sql if you need email+password login and admin user sync:
--   psql -U postgres -d skyline_new_system -v ON_ERROR_STOP=1 -f bridge_users_for_django_auth.sql
--
-- Safe to re-run: uses IF NOT EXISTS / idempotent updates.

BEGIN;

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS password_hash character varying(128) NOT NULL DEFAULT '';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS username character varying(150);
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT TRUE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT FALSE;

UPDATE public.users SET username = email WHERE username IS NULL OR trim(username) = '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_username_key'
  ) THEN
    ALTER TABLE public.users ADD CONSTRAINT users_username_key UNIQUE (username);
  END IF;
END $$;

COMMIT;
