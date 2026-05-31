#!/usr/bin/env bash
# One-time VPS fix: Gunicorn TCP + nginx /api proxy. Run as root.
#   sudo bash scripts/fix-nginx-on-vps-now.sh
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo bash $0" >&2
  exit 1
fi

ROOT="${STAYLINE_ROOT:-/var/www/stayline/skyline_booking}"
cd "$ROOT"

echo "[fix] Remove duplicate nginx site symlink if present"
rm -f /etc/nginx/sites-enabled/stayline

echo "[fix] Gunicorn -> 127.0.0.1:8001 (no unix socket / AppArmor issues)"
if ! bash "$ROOT/scripts/restart-gunicorn-vps.sh"; then
  echo "[fix] Gunicorn restart failed — see errors above"
  exit 1
fi

echo "[fix] Nginx site from repo template (TCP upstream)"
bash "$ROOT/scripts/install-nginx-stayline-vps.sh"

echo "[fix] Deploy sudoers"
cp "$ROOT/scripts/deploy.sudoers" /etc/sudoers.d/deploy
chmod 440 /etc/sudoers.d/deploy
visudo -c

echo "[fix] Direct Gunicorn TCP check"
curl -sf -H "Host: staylinebooking.com" "http://127.0.0.1:8001/api/health/" | head -c 200
echo ""

echo "[fix] Public HTTPS API check"
code="$(curl -sf -o /tmp/stayline_health.json -w '%{http_code}' https://staylinebooking.com/api/health/ || echo 000)"
echo "HTTPS /api/health/ HTTP $code"
if [ "$code" = "200" ]; then
  head -c 200 /tmp/stayline_health.json
  echo ""
  echo "[fix] SUCCESS — site API working"
else
  echo "[fix] FAILED"
  tail -15 /var/log/nginx/error.log 2>/dev/null || true
  ss -ltnp | grep 8001 || true
  exit 1
fi
