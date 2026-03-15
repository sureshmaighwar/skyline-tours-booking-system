#!/usr/bin/env bash
# Database restore from backup (local file or S3)
# Usage: ./scripts/restore.sh [path-to-backup.sql.gz]
#         ./scripts/restore.sh s3://bucket/db/skyline_booking_20250101_120000.sql.gz
# WARNING: This overwrites the current database. Use with caution.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

[ -f .env ] && export $(grep -v '^#' .env | xargs)

DB_NAME="${POSTGRES_DB:-skyline_booking}"
DB_USER="${POSTGRES_USER:-postgres}"
DB_HOST="${POSTGRES_HOST:-localhost}"
PGPASSWORD="${POSTGRES_PASSWORD:-postgres}"
BACKUP_SOURCE="${1:-}"

if [ -z "$BACKUP_SOURCE" ]; then
  echo "Usage: $0 <path-to-backup.sql.gz or s3://bucket/key>"
  exit 1
fi

RESTORE_FILE="/tmp/restore_$$.sql.gz"
trap "rm -f $RESTORE_FILE" EXIT

if [[ "$BACKUP_SOURCE" == s3://* ]]; then
  echo "==> Downloading from S3: $BACKUP_SOURCE"
  aws s3 cp "$BACKUP_SOURCE" "$RESTORE_FILE"
else
  cp "$BACKUP_SOURCE" "$RESTORE_FILE"
fi

echo "==> Restoring into $DB_NAME@$DB_HOST (this will overwrite existing data)"
read -p "Continue? [y/N] " -n 1 -r; echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then exit 1; fi

PGPASSWORD="$PGPASSWORD" psql -h "$DB_HOST" -U "$DB_USER" -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();" 2>/dev/null || true
PGPASSWORD="$PGPASSWORD" dropdb -h "$DB_HOST" -U "$DB_USER" --if-exists "$DB_NAME"
PGPASSWORD="$PGPASSWORD" createdb -h "$DB_HOST" -U "$DB_USER" "$DB_NAME"
gunzip -c "$RESTORE_FILE" | PGPASSWORD="$PGPASSWORD" psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -q
echo "==> Restore complete."
