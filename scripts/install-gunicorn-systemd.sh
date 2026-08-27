#!/usr/bin/env bash
# Install/update stayline-gunicorn systemd unit (TCP 127.0.0.1:8001). Run as root once.
set -euo pipefail
ROOT="${STAYLINE_ROOT:-/var/www/stayline/skyline_booking}"
exec bash "$ROOT/scripts/restart-gunicorn-vps.sh"
