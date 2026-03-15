#!/usr/bin/env bash
# Production deployment via SSH
# Usage: ./scripts/deploy.sh [staging|production] [host]
# Example: ./scripts/deploy.sh production deploy@api.skylinetours.com

set -euo pipefail
ENV="${1:-production}"
HOST="${2:-deploy@api.skylinetours.com}"
REPO_URL="${REPO_URL:-https://github.com/sureshbarach2001/skyline-tours-booking-system.git}"
APP_DIR="${APP_DIR:-/opt/skyline-booking}"

echo "==> Deploying Skyline Booking ($ENV) to $HOST"
ssh "$HOST" "cd $APP_DIR && git fetch origin main && git reset --hard origin/main"
ssh "$HOST" "cd $APP_DIR && docker compose -f docker-compose.yml -f docker-compose.prod.yml build web celery celery-beat"
ssh "$HOST" "cd $APP_DIR && docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d"
ssh "$HOST" "cd $APP_DIR && docker compose exec -T web python manage.py migrate --noinput"
ssh "$HOST" "cd $APP_DIR && docker compose exec -T web python manage.py collectstatic --noinput"
echo "==> Deploy complete. Running health check..."
sleep 5
curl -sf "https://api.skylinetours.com/api/health/" || true
echo "==> Done."
