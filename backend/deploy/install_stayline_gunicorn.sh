#!/usr/bin/env bash
# Run ON THE VPS once (as root), from any directory.
# Creates app user if missing, fixes ownership, installs systemd unit, starts Gunicorn.
set -euo pipefail

APP_ROOT="/var/www/stayline/skyline_booking"
BACKEND="${APP_ROOT}/backend"
UNIT_SRC="${BACKEND}/deploy/stayline-gunicorn.service"
UNIT_DST="/etc/systemd/system/stayline-gunicorn.service"

if [[ ! -f "${BACKEND}/manage.py" ]]; then
  echo "ERROR: ${BACKEND}/manage.py not found. Set APP_ROOT in this script if your path differs."
  exit 1
fi

if [[ ! -x "${BACKEND}/.venv/bin/gunicorn" ]]; then
  echo "ERROR: Gunicorn not found at ${BACKEND}/.venv/bin/gunicorn — create venv and pip install -r requirements.txt first."
  exit 1
fi

if ! id stayline &>/dev/null; then
  useradd --system --home "${APP_ROOT}" --shell /bin/bash stayline
  echo "Created system user: stayline"
fi

usermod -aG www-data stayline || true
mkdir -p "${BACKEND}/logs"
chown -R stayline:www-data "${APP_ROOT}"
chmod 750 "${BACKEND}"

if [[ ! -f "${UNIT_SRC}" ]]; then
  echo "ERROR: Unit template missing: ${UNIT_SRC}"
  exit 1
fi

install -m 0644 "${UNIT_SRC}" "${UNIT_DST}"
systemctl daemon-reload
systemctl enable stayline-gunicorn.service
systemctl restart stayline-gunicorn.service
systemctl --no-pager --full status stayline-gunicorn.service || true
echo "Done. Check: ls -la ${BACKEND}/gunicorn.sock && sudo systemctl status stayline-gunicorn"
