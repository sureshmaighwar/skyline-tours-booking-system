#!/usr/bin/env bash
# Reassign public schema objects to POSTGRES_USER from .env (fixes "must be owner of table …" on migrate).
# Run on VPS as root or deploy (needs: sudo -u postgres psql): bash scripts/fix-postgres-ownership.sh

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
ALTER SCHEMA public OWNER TO ${DB_USER};
GRANT ALL ON SCHEMA public TO ${DB_USER};
GRANT CREATE ON SCHEMA public TO ${DB_USER};

DO \$\$
DECLARE
  r RECORD;
  kind text;
BEGIN
  FOR r IN
    SELECT c.relkind, c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'S', 'v', 'm', 'p')
      AND pg_get_userbyid(c.relowner) <> '${DB_USER}'
  LOOP
    kind := CASE r.relkind
      WHEN 'r' THEN 'TABLE'
      WHEN 'S' THEN 'SEQUENCE'
      WHEN 'v' THEN 'VIEW'
      WHEN 'm' THEN 'MATERIALIZED VIEW'
      WHEN 'p' THEN 'TABLE'
    END;
    EXECUTE format('ALTER %s public.%I OWNER TO ${DB_USER}', kind, r.relname);
  END LOOP;
END \$\$;
SQL

echo "[fix-db] Ownership updated for ${DB_USER}@${DB_NAME}"
