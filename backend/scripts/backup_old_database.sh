#!/usr/bin/env bash
# =============================================================================
# Stayline — backup PostgreSQL database before migration (prompt_01)
#
# Creates a custom-format pg_dump (.dump) for full restore with pg_restore.
# Does NOT delete any database objects.
#
# Usage (Git Bash, WSL, or Linux/macOS):
#   cd backend/scripts
#   chmod +x backup_old_database.sh
#   export PGPASSWORD='your_postgres_password'   # optional; else pg_dump prompts
#   ./backup_old_database.sh
#
# Override defaults:
#   BACKUP_DIR=/path/to/backups DB_NAME=mydb DB_USER=postgres ./backup_old_database.sh
#
# Windows (PowerShell): use backup_old_database.ps1 in this folder instead.
# =============================================================================

set -euo pipefail

# Default backup root — matches project layout (apostrophe in "Project's" is valid in bash quotes)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../../.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-${REPO_ROOT}/backups}"

DATE="$(date +%Y%m%d_%H%M%S)"
DB_NAME="${DB_NAME:-skyline_booking}"
DB_USER="${DB_USER:-postgres}"
DUMP_NAME="backup_${DATE}.dump"

mkdir -p "${BACKUP_DIR}"

echo "==================================================================="
echo "Stayline pre-migration backup"
echo "==================================================================="
echo "Database : ${DB_NAME}"
echo "Role     : ${DB_USER}"
echo "Output   : ${BACKUP_DIR}/${DUMP_NAME}"
echo "==================================================================="
echo "Creating backup (custom format -F c)..."
echo "DO NOT DELETE this file until migration is verified and tested."
echo ""

pg_dump -U "${DB_USER}" -d "${DB_NAME}" -F c -f "${BACKUP_DIR}/${DUMP_NAME}"

echo ""
echo "Backup created successfully:"
echo "  ${BACKUP_DIR}/${DUMP_NAME}"
echo ""
echo "Next (optional): export key tables to CSV —"
echo "  psql -U \"${DB_USER}\" -d \"${DB_NAME}\" -f \"${SCRIPT_DIR}/export_old_data.sql\""
echo ""
echo "Record this path and timestamp in your runbook."
echo "==================================================================="
