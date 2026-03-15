#!/usr/bin/env bash
# Collect static files (local or inside container)
# Usage: ./scripts/collectstatic.sh [--container]

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

if [ "${1:-}" = "--container" ]; then
  docker compose exec web python manage.py collectstatic --noinput --clear
else
  [ -f .env ] && export $(grep -v '^#' .env | xargs)
  cd backend && python manage.py collectstatic --noinput --clear
fi
echo "==> Static files collected."
