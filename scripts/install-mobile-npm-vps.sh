#!/usr/bin/env bash
# Clean npm ci for mobile/ on VPS. Run as stayline from repo root or set STAYLINE_MOBILE_DIR.
set -euo pipefail

MOBILE_DIR="${STAYLINE_MOBILE_DIR:-/var/www/stayline/skyline_booking/mobile}"
CACHE_DIR="$MOBILE_DIR/.cache"

log() { echo "[deploy][mobile] $*"; }

cd "$MOBILE_DIR"
mkdir -p "$CACHE_DIR/tmp"
export TMPDIR="$CACHE_DIR/tmp"
export CI=1

log "Removing stale node_modules..."
rm -rf node_modules

log "npm ci..."
if ! npm ci --no-audit --no-fund; then
  log "npm ci failed — clearing cache and retrying..."
  npm cache clean --force
  rm -rf node_modules
  npm ci --no-audit --no-fund
elif [ ! -f node_modules/expo/package.json ]; then
  log "expo missing after npm ci — clearing cache and retrying..."
  npm cache clean --force
  rm -rf node_modules
  npm ci --no-audit --no-fund
fi

if [ ! -f node_modules/expo/package.json ]; then
  echo "FATAL: node_modules/expo not present after npm ci." >&2
  echo "Check disk space and inodes:" >&2
  df -h "$MOBILE_DIR" || true
  df -i "$MOBILE_DIR" || true
  exit 1
fi

log "npm dependencies OK — expo present"
