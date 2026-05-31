#!/usr/bin/env bash
# Install/update stayline-gunicorn systemd unit (TCP 127.0.0.1:8001). Run as root once.
set -euo pipefail
ROOT="${STAYLINE_ROOT:-/var/www/stayline/skyline_booking}"
SRC="$ROOT/backend/deploy/stayline-gunicorn.service"
DST="/etc/systemd/system/stayline-gunicorn.service"
[ -f "$SRC" ] || { echo "Missing $SRC"; exit 1; }
cp "$SRC" "$DST"
systemctl daemon-reload
systemctl enable stayline-gunicorn
systemctl restart stayline-gunicorn
sleep 2
curl -sf -H "Host: staylinebooking.com" "http://127.0.0.1:8001/api/health/" | head -c 120
echo ""
echo "Gunicorn listening on 127.0.0.1:8001 OK"
