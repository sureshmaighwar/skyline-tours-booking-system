#!/usr/bin/env bash
# Database backup to S3 (or local)
# Usage: ./scripts/backup.sh
# Requires: POSTGRES_* in env or .env; AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY and S3_BACKUP_BUCKET for S3

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

if [ -f .env ]; then
  set -a
  source .env
  set +a
fi

DB_NAME="${POSTGRES_DB:-skyline_booking}"
DB_USER="${POSTGRES_USER:-postgres}"
DB_HOST="${POSTGRES_HOST:-localhost}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="skyline_booking_${TIMESTAMP}.sql.gz"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$BACKUP_DIR"
LOCAL_PATH="$BACKUP_DIR/$BACKUP_FILE"

echo "==> Backing up database $DB_NAME@$DB_HOST to $LOCAL_PATH"
PGPASSWORD="${POSTGRES_PASSWORD:-postgres}" pg_dump -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" --no-owner --no-acl | gzip > "$LOCAL_PATH"
echo "==> Backup saved: $LOCAL_PATH"

if [ -n "${S3_BACKUP_BUCKET:-}" ]; then
  echo "==> Uploading to S3 s3://$S3_BACKUP_BUCKET/"
  aws s3 cp "$LOCAL_PATH" "s3://$S3_BACKUP_BUCKET/db/$BACKUP_FILE"
  echo "==> S3 upload done. Retention: delete backups older than 7 days (use lifecycle rule or cron)."
fi
echo "==> Done."
