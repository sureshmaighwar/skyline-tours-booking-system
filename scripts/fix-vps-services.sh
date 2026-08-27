#!/usr/bin/env bash
# One-time VPS fix: Gunicorn 8001, Daphne 8002, disable duplicate stayline.service
# Run as root: sudo bash scripts/fix-vps-services.sh
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo bash $0" >&2
  exit 1
fi

ROOT="${STAYLINE_ROOT:-/var/www/stayline/skyline_booking}"

echo "[services] Disable legacy duplicate stayline.service (conflicts with stayline-gunicorn)"
systemctl stop stayline.service 2>/dev/null || true
systemctl disable stayline.service 2>/dev/null || true

echo "[services] Move Daphne off port 8001 -> 8002"
systemctl stop stayline-daphne 2>/dev/null || true
if [ -f "$ROOT/backend/deploy/stayline-daphne.service" ]; then
  cp "$ROOT/backend/deploy/stayline-daphne.service" /etc/systemd/system/stayline-daphne.service
else
  cp "$ROOT/backend/deploy/stayline-daphne.service.example" /etc/systemd/system/stayline-daphne.service
fi
systemctl daemon-reload
systemctl enable stayline-daphne
systemctl start stayline-daphne

echo "[services] Gunicorn on 127.0.0.1:8001"
bash "$ROOT/scripts/restart-gunicorn-vps.sh"

echo "[services] Verify listeners"
ss -ltnp | grep -E ':8001|:8002' || true
curl -sf -H "Host: staylinebooking.com" http://127.0.0.1:8001/api/health/ | head -c 120
echo ""
echo "[services] OK"
