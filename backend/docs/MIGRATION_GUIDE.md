# Migrating an existing database to FinalDB.sql

This guide covers moving a **legacy PostgreSQL** database to the schema described in `docs/Database/FinalDB.sql`, using:

- `migrations/update_to_final_schema.sql` — structural changes (table renames, junction cleanup, FKs, indexes)
- `apps/core/migrations/0001_update_schema.py` — data fixes (`users.role` → `user_type`, optional `booking` → `reservation` row copy)
- `migrations/rollback_update.sql` — best-effort reverse of renames (full restore should use backup)
- `scripts/verify_schema.py` — checks tables, columns, foreign keys, and indexes

The current Django codebase already targets the FinalDB layout (`reservation`, `user_type`, composite junction tables, and so on). Use this path when your **database** was created from an older schema (for example a `booking` table or junction tables with surrogate `id` columns).

## Prerequisites

- PostgreSQL (the SQL scripts use `plpgsql` and PostgreSQL catalogs).
- Django **5.2+** (see `requirements.txt` — `CompositePrimaryKey` and project settings).
- A **full backup** before any change.

## 1. Backup (required)

Custom format (recommended for restore):

```bash
pg_dump -h HOST -U USER -d DBNAME -Fc -f backup_pre_final_schema_$(date +%Y%m%d).dump
```

Plain SQL:

```bash
pg_dump -h HOST -U USER -d DBNAME --schema=public -f backup_pre_final_schema.sql
```

Store the file off the server and confirm the dump completes without errors.

## 2. Test on development first

1. Restore a copy of production data into a **development** database (or use a fresh clone).
2. Apply steps 3–5 on that database only.
3. Run `python scripts/verify_schema.py` and smoke-test APIs and the frontend.
4. Only then schedule production.

## 3. Apply the SQL migration

From the **backend** directory (adjust connection flags as needed):

```bash
psql -h HOST -U USER -d DBNAME -v ON_ERROR_STOP=1 -f migrations/update_to_final_schema.sql
```

What the script does (when applicable):

- Renames `booking` or `bookings_booking` to `reservation` if `reservation` does not exist.
- Renames legacy column names on the reservation table (for example `cancellation_*` → `cancelation_*`, `total_amount` → `total_payment`).
- Renames `transactions_log.booking_id` to `reservation_id` when present.
- Rebuilds `room_amenity` / `room_platform` if they contain extra or surrogate-key columns so they match FinalDB (composite primary keys, `price_usd` on `room_platform`).
- Adds foreign keys that are still missing.
- Creates performance indexes from FinalDB (and may rename `idx_txn_log_reservation` → `idx_transactions_log_reservation`).

If the script fails (for example on invalid FK data), fix the reported rows or restore from backup, then retry after correction.

## 4. Run Django migrations

```bash
cd skyline_booking/backend
python manage.py migrate
```

This applies `core.0001_update_schema`, which:

- If `public.users.role` exists, copies values into `user_type` / `user_type_id`, then drops `role`.
- If both `public.booking` and `public.reservation` exist, inserts rows from `booking` into `reservation` where `id` is not already present (unusual legacy case).

## 5. Verification

```bash
python scripts/verify_schema.py
```

A non-zero exit code lists missing tables, columns, foreign keys, or indexes compared to the FinalDB core model.

**Data checks (manual):**

- Row counts for `reservation`, `users`, `transactions_log`, and junction tables before vs after (your own queries or spreadsheet).
- Spot-check a few reservations and transaction logs in the admin or API.

**Application checks:**

- Authenticate, list rooms, create/update reservations, payments webhooks or test payments, admin reports, and any door-lock or maintenance flows you use.

## 6. Rollback

**Preferred:** restore from the backup taken in step 1:

```bash
pg_restore -h HOST -U USER -d DBNAME --clean --if-exists backup_pre_final_schema_YYYYMMDD.dump
```

**Best-effort SQL rollback** (table/column renames only; does not rebuild old junction shapes):

```bash
psql -h HOST -U USER -d DBNAME -v ON_ERROR_STOP=1 -f migrations/rollback_update.sql
```

Note: after `rollback_update.sql`, if the table is named `booking` again, the **current** Django models expect `reservation` — you must either restore from backup or re-run the forward SQL before using the app.

To reverse only the Django data migration (does not recreate a dropped `role` column):

```bash
python manage.py migrate core zero
```

## Troubleshooting

| Symptom | Likely cause | What to do |
|--------|----------------|------------|
| `ERROR: insert or update on table "reservation" violates foreign key` | Orphan `user_id` / `room_id` / `platform_id` | Clean or null out bad FKs, or fix referenced rows; then re-run SQL or add FK with `NOT VALID` / validate later. |
| `ERROR: could not create unique index` / duplicate key on junction rebuild | Duplicate `(room_id, amenity_id)` or `(room_id, platform_id)` | Deduplicate source data, pick canonical `price_usd` for `room_platform`, then re-run. |
| `verify_schema.py` reports extra columns | Django-only tables (`payments_payment`, `bookings_review`, …) | Expected; the script compares **core** FinalDB tables. Extra columns on core tables may be legacy — align with FinalDB or document as extension. |
| Migration succeeds but API errors | Code/cache expecting old table names | Restart app workers; confirm `DATABASE_URL` / `settings` point to the migrated DB. |

## 7. Documentation of changes

Keep a short change log for your environment:

- Backup file name and date.
- Whether `update_to_final_schema.sql` and `migrate` ran cleanly.
- Output of `verify_schema.py` (pass/fail).
- Any manual data fixes applied.

## Reference files

| File | Purpose |
|------|---------|
| `docs/Database/FinalDB.sql` | Canonical DDL and index list |
| `migrations/update_to_final_schema.sql` | Forward structural migration |
| `migrations/rollback_update.sql` | Best-effort rename rollback |
| `apps/core/migrations/0001_update_schema.py` | Data migration |
| `scripts/verify_schema.py` | Schema verification |
