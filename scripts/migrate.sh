#!/usr/bin/env bash
# Run Django migrations (local or inside container)
# Usage: ./scripts/migrate.sh [--container]

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

if [ "${1:-}" = "--container" ]; then
  docker compose exec web python manage.py migrate --noinput
else
  [ -f .env ] && export $(grep -v '^#' .env | xargs)
  cd backend && python manage.py migrate --noinput
fi
echo "==> Migrations complete."
