#!/usr/bin/env bash
# Restart all Docker Compose services
# Usage: ./scripts/restart.sh

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Restarting Skyline Booking services..."
docker compose restart
echo "==> Done. Check: docker compose ps"
