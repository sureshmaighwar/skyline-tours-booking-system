#!/usr/bin/env bash
# Install Stayline nginx site and remove duplicate server_name blocks (fixes 502 + cert conflicts).
# Run on VPS as root: sudo bash scripts/install-nginx-stayline-vps.sh
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo bash $0" >&2
  exit 1
fi

ROOT="${STAYLINE_ROOT:-/var/www/stayline/skyline_booking}"
SOURCE="$ROOT/backend/deploy/nginx-stayline-vps.conf"
SITE_AVAILABLE="/etc/nginx/sites-available/staylinebooking"
SITE_ENABLED="/etc/nginx/sites-enabled/staylinebooking"

if [ ! -f "$SOURCE" ]; then
  echo "Missing nginx template: $SOURCE" >&2
  exit 1
fi

if [ -f "$SITE_AVAILABLE" ]; then
  cp -a "$SITE_AVAILABLE" "${SITE_AVAILABLE}.bak.$(date +%Y%m%d%H%M%S)"
fi

echo "[nginx] Removing duplicate staylinebooking.com site configs..."
shopt -s nullglob
for f in /etc/nginx/sites-enabled/*; do
  [ -e "$f" ] || continue
  resolved="$(readlink -f "$f" 2>/dev/null || echo "$f")"
  if [ "$resolved" = "$(readlink -f "$SITE_AVAILABLE" 2>/dev/null || echo "__none__")" ]; then
    continue
  fi
  if grep -qE 'server_name[^;]*staylinebooking\.com' "$f" 2>/dev/null; then
    echo "  disable: $f"
    rm -f "$f"
  fi
done
shopt -u nullglob

echo "[nginx] Installing $SOURCE -> $SITE_AVAILABLE"
cp "$SOURCE" "$SITE_AVAILABLE"
ln -sf "$SITE_AVAILABLE" "$SITE_ENABLED"

sock="$ROOT/backend/gunicorn.sock"
if [ -S "$sock" ]; then
  chown stayline:www-data "$sock"
  chmod 660 "$sock"
fi

echo "[nginx] Testing configuration..."
/usr/sbin/nginx -t
systemctl reload nginx
echo "[nginx] OK — single staylinebooking.com site active"
