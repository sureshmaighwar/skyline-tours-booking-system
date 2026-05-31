#!/usr/bin/env bash
# Reassign public schema objects to POSTGRES_USER from .env (fixes "must be owner of table …" on migrate).
# Run on VPS as root or deploy (needs: sudo -u postgres psql): bash scripts/fix-postgres-ownership.sh
#
# Note: ALTER TABLE … OWNER also transfers column-linked sequences; do not ALTER those sequences separately.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if [ -f "$ROOT_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/.env"
  set +a
fi

DB_NAME="${POSTGRES_DB:-skyline_booking}"
DB_USER="${POSTGRES_USER:-skyline_user}"

if ! id postgres &>/dev/null; then
  echo "ERROR: OS user postgres not found"
  exit 1
fi

echo "[fix-db] Ensuring ${DB_USER} owns public objects in database ${DB_NAME}..."

sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$DB_NAME" <<SQL
ALTER DATABASE ${DB_NAME} OWNER TO ${DB_USER};
ALTER SCHEMA public OWNER TO ${DB_USER};
GRANT ALL ON SCHEMA public TO ${DB_USER};
GRANT CREATE ON SCHEMA public TO ${DB_USER};

DO \$\$
DECLARE
  r RECORD;
BEGIN
  -- Tables first (also reassigns serial/identity sequences linked to columns).
  FOR r IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tableowner <> '${DB_USER}'
  LOOP
    EXECUTE format('ALTER TABLE public.%I OWNER TO ${DB_USER}', r.tablename);
    RAISE NOTICE 'table owner -> ${DB_USER}: %', r.tablename;
  END LOOP;

  -- Views / materialized views.
  FOR r IN
    SELECT c.relname, c.relkind
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('v', 'm')
      AND pg_get_userbyid(c.relowner) <> '${DB_USER}'
  LOOP
    EXECUTE format(
      'ALTER %s public.%I OWNER TO ${DB_USER}',
      CASE r.relkind WHEN 'v' THEN 'VIEW' ELSE 'MATERIALIZED VIEW' END,
      r.relname
    );
    RAISE NOTICE 'view owner -> ${DB_USER}: %', r.relname;
  END LOOP;

  -- Standalone sequences only (skip sequences owned by a table column).
  FOR r IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'S'
      AND pg_get_userbyid(c.relowner) <> '${DB_USER}'
      AND NOT EXISTS (
        SELECT 1
        FROM pg_depend d
        WHERE d.objid = c.oid
          AND d.deptype = 'a'
          AND d.classid = 'pg_class'::regclass
      )
  LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO ${DB_USER}', r.relname);
    RAISE NOTICE 'sequence owner -> ${DB_USER}: %', r.relname;
  END LOOP;
END \$\$;
SQL

echo "[fix-db] Ownership updated for ${DB_USER}@${DB_NAME}"
