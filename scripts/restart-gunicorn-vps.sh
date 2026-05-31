#!/usr/bin/env bash
# Diagnose + restart Gunicorn on VPS (TCP 127.0.0.1:8001). Run as root.
#   sudo bash scripts/restart-gunicorn-vps.sh
set -euo pipefail

ROOT="${STAYLINE_ROOT:-/var/www/stayline/skyline_booking}"
BACKEND="$ROOT/backend"
SRC="$BACKEND/deploy/stayline-gunicorn.service"
DST="/etc/systemd/system/stayline-gunicorn.service"
OVERRIDE_DIR="/etc/systemd/system/stayline-gunicorn.service.d"
ENV_FILE="$ROOT/.env"
PORT=8001

stop_port_holders() {
  echo "Stopping services that may hold port $PORT (e.g. old Daphne ASGI)..."
  systemctl stop stayline.service 2>/dev/null || true
  systemctl disable stayline.service 2>/dev/null || true
  systemctl stop stayline-daphne 2>/dev/null || true
  for svc in daphne stayline-asgi stayline-websocket skyline-daphne; do
    if systemctl list-unit-files "${svc}.service" 2>/dev/null | grep -q "${svc}.service"; then
      systemctl stop "$svc" 2>/dev/null || true
      systemctl disable "$svc" 2>/dev/null || true
      echo "  stopped/disabled: $svc"
    fi
  done
  pkill -f "daphne.*:${PORT}" 2>/dev/null || true
  pkill -f "daphne.*127.0.0.1:${PORT}" 2>/dev/null || true
}

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo bash $0" >&2
  exit 1
fi

echo "=== [1/7] Stop service + clear port $PORT ==="
systemctl stop stayline-gunicorn 2>/dev/null || true
stop_port_holders
sleep 1
if ss -ltnp 2>/dev/null | grep -q ":${PORT} "; then
  echo "Port $PORT still in use — killing holder(s):"
  ss -ltnp | grep ":${PORT} " || true
  if command -v fuser >/dev/null 2>&1; then
    fuser -k "${PORT}/tcp" 2>/dev/null || true
  else
    pkill -f "127.0.0.1:${PORT}" 2>/dev/null || true
    pkill -f "gunicorn.*${PORT}" 2>/dev/null || true
  fi
  sleep 2
fi
if ss -ltnp 2>/dev/null | grep -q ":${PORT} "; then
  echo "ERROR: port $PORT still busy after kill. Run: ss -ltnp | grep $PORT"
  exit 1
fi
echo "Port $PORT is free"

echo "=== [2/7] Remove stale systemd drop-in override (common bind conflict) ==="
if [ -f "${OVERRIDE_DIR}/override.conf" ]; then
  echo "--- old ${OVERRIDE_DIR}/override.conf ---"
  cat "${OVERRIDE_DIR}/override.conf"
  rm -f "${OVERRIDE_DIR}/override.conf"
  rmdir "${OVERRIDE_DIR}" 2>/dev/null || true
  echo "Removed override.conf"
else
  echo "No override.conf"
fi

echo "=== [3/7] Django check (stayline user) ==="
[ -f "$BACKEND/.venv/bin/gunicorn" ] || { echo "Missing venv gunicorn"; exit 1; }
[ -f "$ENV_FILE" ] || { echo "Missing $ENV_FILE"; exit 1; }
sudo -u stayline bash -lc "
  set -e
  cd '$BACKEND'
  source .venv/bin/activate
  set -a
  source '$ENV_FILE'
  set +a
  python manage.py check
"

echo "=== [4/7] Install systemd unit ==="
cp "$SRC" "$DST"
systemctl daemon-reload
systemctl enable stayline-gunicorn

echo "=== [5/7] Start stayline-gunicorn ==="
systemctl start stayline-gunicorn
sleep 4

if ! systemctl is-active --quiet stayline-gunicorn; then
  echo "ERROR: stayline-gunicorn not active"
  systemctl status stayline-gunicorn --no-pager -l || true
  journalctl -u stayline-gunicorn -n 40 --no-pager || true
  tail -30 "$BACKEND/logs/gunicorn_error.log" 2>/dev/null || true
  exit 1
fi

echo "=== [6/7] Verify port $PORT listener (must be gunicorn, not daphne) ==="
listener="$(ss -ltnp 2>/dev/null | grep ":${PORT} " || true)"
echo "$listener"
if echo "$listener" | grep -q daphne; then
  echo "ERROR: Daphne still owns port $PORT — disable its systemd unit and re-run this script"
  exit 1
fi
if ! echo "$listener" | grep -q gunicorn; then
  echo "ERROR: gunicorn not listening on $PORT"
  exit 1
fi

echo "=== [7/7] Health http://127.0.0.1:${PORT}/api/health/ ==="
ok=0
for _ in $(seq 1 15); do
  if curl -sf -H "Host: staylinebooking.com" "http://127.0.0.1:${PORT}/api/health/" >/tmp/gunicorn_health.json 2>/dev/null; then
    ok=1
    break
  fi
  sleep 1
done
if [ "$ok" -ne 1 ]; then
  echo "ERROR: health check failed"
  journalctl -u stayline-gunicorn -n 30 --no-pager || true
  exit 1
fi
cat /tmp/gunicorn_health.json
echo ""
echo "OK: Gunicorn on 127.0.0.1:${PORT}"
