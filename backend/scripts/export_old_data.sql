-- =============================================================================
-- Stayline — export core tables to CSV before migration (prompt_01)
--
-- Prerequisites:
--   1. Create the output folder (e.g. mkdir backups from repo root).
--   2. Run psql with working directory set so the paths below resolve, OR edit
--      the TO '...' paths to absolute locations.
--
-- Examples:
--   cd <Room-Booking repo root>   # folder that contains skyline_booking/ and backups/
--   mkdir -p backups
--   psql -U postgres -d skyline_booking -f skyline_booking/backend/scripts/export_old_data.sql
--
-- Absolute path on Windows (apostrophe in Project's → double the quote in SQL):
--   \\copy (SELECT * FROM public.users) TO 'E:/Project''s/Sky-Line-Tours/Room-Booking/backups/users_export.csv' WITH (FORMAT csv, HEADER true);
--
-- This file uses paths relative to the CURRENT WORKING DIRECTORY when you start psql.
-- =============================================================================

\set ON_ERROR_STOP on

\echo 'Exporting public.users ...'
\copy (SELECT * FROM public.users) TO 'backups/users_export.csv' WITH (FORMAT csv, HEADER true);

\echo 'Exporting public.rooms ...'
\copy (SELECT * FROM public.rooms) TO 'backups/rooms_export.csv' WITH (FORMAT csv, HEADER true);

\echo 'Exporting public.reservation ...'
\copy (SELECT * FROM public.reservation) TO 'backups/reservations_export.csv' WITH (FORMAT csv, HEADER true);

\echo 'Exporting public.transactions_log ...'
\copy (SELECT * FROM public.transactions_log) TO 'backups/transactions_export.csv' WITH (FORMAT csv, HEADER true);

\echo 'Done. CSV files written under backups/ (relative to cwd).'
