-- =============================================================================
-- Stayline new_schema.sql — verification (prompt_03)
-- Run after: psql -U postgres -d YOUR_DB -v ON_ERROR_STOP=1 -f new_schema.sql
--
-- In psql: \i new_schema_verify.sql
-- =============================================================================

-- 1) List application tables (expect 14 core + 2 views; views in pg_views)
SELECT tablename
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename NOT LIKE 'pg_%'
ORDER BY tablename;

-- 2) Indexes
SELECT indexname, tablename
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- 3) Constraints (sample)
SELECT conname, contype, conrelid::regclass AS table_name
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
ORDER BY conrelid::regclass::text, conname;

-- 4) Triggers
SELECT trigger_name, event_object_table AS table_name
FROM information_schema.triggers
WHERE trigger_schema = 'public'
ORDER BY event_object_table, trigger_name;

-- ----- Expected row counts (match seed data in new_schema.sql) -----
SELECT 'user_types' AS tbl, COUNT(*) AS expected_7 FROM public.user_types
UNION ALL SELECT 'users', COUNT(*) FROM public.users                    -- 8
UNION ALL SELECT 'room_status', COUNT(*) FROM public.room_status       -- 5
UNION ALL SELECT 'room_type', COUNT(*) FROM public.room_type           -- 7
UNION ALL SELECT 'buildings', COUNT(*) FROM public.buildings         -- 2
UNION ALL SELECT 'rooms', COUNT(*) FROM public.rooms                  -- 8
UNION ALL SELECT 'room_images', COUNT(*) FROM public.room_images       -- 7
UNION ALL SELECT 'platforms', COUNT(*) FROM public.platforms          -- 7
UNION ALL SELECT 'room_platforms', COUNT(*) FROM public.room_platforms -- 7
UNION ALL SELECT 'cancelation_reasons', COUNT(*) FROM public.cancelation_reasons -- 7
UNION ALL SELECT 'reservations', COUNT(*) FROM public.reservations      -- 5
UNION ALL SELECT 'transaction_types', COUNT(*) FROM public.transaction_types -- 6
UNION ALL SELECT 'transaction_sources', COUNT(*) FROM public.transaction_sources -- 7
UNION ALL SELECT 'transactions_log', COUNT(*) FROM public.transactions_log; -- 6

-- 5) Sample spot checks (prompt-style; names are lowercase in PostgreSQL)
SELECT id, email, user_type_id FROM public.users ORDER BY id;

SELECT room_number, room_name, websites_price_per_night FROM public.rooms ORDER BY id;

SELECT id, check_in, check_out, total_payment, actually_paid FROM public.reservations ORDER BY id;

-- 6) Views exist
SELECT table_name FROM information_schema.views WHERE table_schema = 'public' ORDER BY 1;

-- 7) Invalid FK insert should fail (expect ERROR on second line — run in transaction)
-- BEGIN;
-- INSERT INTO public.reservations (user_id, room_id, platform_id, check_in, check_out, total_payment)
-- VALUES (99999, 1, 1, CURRENT_DATE + 7, CURRENT_DATE + 9, 100.00);
-- ROLLBACK;
