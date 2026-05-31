#!/usr/bin/env bash
# VPS production deploy: backup DB, pull code, migrate, rebuild frontend, health check, rollback on failure.
# Usage: bash scripts/deploy-vps-production.sh
# Run as deploy user (GitHub Actions) or manually from repo root on the server.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
KEEP_BACKUPS="${KEEP_BACKUPS:-5}"
HEALTH_URL="${PROD_HEALTH_URL:-https://staylinebooking.com}"
EXPO_API_URL="${EXPO_PUBLIC_API_URL:-https://staylinebooking.com/api}"
EXPO_WEB_URL="${EXPO_PUBLIC_WEB_URL:-https://staylinebooking.com}"
GIT_BRANCH="${DEPLOY_GIT_BRANCH:-main}"

PREV_GIT_SHA=""
BACKUP_FILE=""
ROLLBACK_ACTIVE=0

log() { echo "[deploy] $*"; }

# Git runs as stayline (repo owner); HTTPS remotes prompt for password in CI — use SSH deploy key.
git_as_stayline() {
  sudo -u stayline env \
    GIT_TERMINAL_PROMPT=0 \
    REPO_ROOT="$ROOT_DIR" \
    GIT_CMD="$1" \
    bash -s <<'EOF'
set -e
cd "$REPO_ROOT"
git config --global --add safe.directory "$REPO_ROOT" 2>/dev/null || true
if [ -f /home/stayline/.ssh/github_deploy ]; then
  export GIT_SSH_COMMAND="ssh -i /home/stayline/.ssh/github_deploy -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
fi
eval "$GIT_CMD"
EOF
}

current_git_sha() {
  sudo -u stayline git -C "$ROOT_DIR" rev-parse "$1"
}

rollback() {
  if [ "$ROLLBACK_ACTIVE" -eq 0 ]; then
    return
  fi
  log "ROLLBACK: restoring previous release..."
  if [ -n "$PREV_GIT_SHA" ]; then
    git_as_stayline "git reset --hard '$PREV_GIT_SHA'" || true
  fi
  if [ -d "$ROOT_DIR/mobile/dist.prev" ]; then
    sudo -u stayline bash -lc "
      set -e
      cd '$ROOT_DIR/mobile'
      rm -rf dist
      cp -a dist.prev dist
    " 2>/dev/null || true
  fi
  sudo systemctl restart stayline-gunicorn 2>/dev/null || true
  sudo /usr/sbin/nginx -t && sudo /usr/bin/systemctl reload nginx 2>/dev/null || true
  log "ROLLBACK complete. DB backup (if any): ${BACKUP_FILE:-none}"
  exit 1
}

trap rollback ERR

preflight() {
  log "Pre-flight checks..."
  [ -f "$ROOT_DIR/.env" ] || { echo "Missing .env in $ROOT_DIR"; exit 1; }
  [ -d "$ROOT_DIR/backend/.venv" ] || { echo "Missing backend/.venv"; exit 1; }
  command -v node >/dev/null || { echo "node not found"; exit 1; }
  command -v npm >/dev/null || { echo "npm not found"; exit 1; }
  command -v pg_dump >/dev/null || { echo "pg_dump not found"; exit 1; }
  systemctl is-active --quiet stayline-gunicorn || log "WARN: stayline-gunicorn not active yet"
}

backup_database() {
  log "Database backup..."
  mkdir -p "$BACKUP_DIR"
  if [ -f "$ROOT_DIR/.env" ]; then
    set -a
    # shellcheck disable=SC1091
    source "$ROOT_DIR/.env"
    set +a
  fi
  local db_name="${POSTGRES_DB:-skyline_booking}"
  local db_user="${POSTGRES_USER:-postgres}"
  local db_host="${POSTGRES_HOST:-localhost}"
  local ts
  ts="$(date +%Y%m%d_%H%M%S)"
  BACKUP_FILE="$BACKUP_DIR/skyline_${ts}.sql.gz"
  PGPASSWORD="${POSTGRES_PASSWORD:-postgres}" pg_dump \
    -h "$db_host" -U "$db_user" -d "$db_name" \
    --no-owner --no-acl | gzip > "$BACKUP_FILE"
  log "Backup saved: $BACKUP_FILE"
  mapfile -t old_backups < <(ls -1t "$BACKUP_DIR"/skyline_*.sql.gz 2>/dev/null || true)
  if [ "${#old_backups[@]}" -gt "$KEEP_BACKUPS" ]; then
    for ((i = KEEP_BACKUPS; i < ${#old_backups[@]}; i++)); do
      rm -f "${old_backups[$i]}"
      log "Removed old backup: ${old_backups[$i]}"
    done
  fi
}

snapshot_frontend() {
  if sudo -u stayline test -d "$ROOT_DIR/mobile/dist"; then
    sudo -u stayline bash -lc "
      set -e
      cd '$ROOT_DIR/mobile'
      rm -rf dist.prev
      cp -a dist dist.prev
    "
    log "Frontend snapshot: mobile/dist.prev"
  fi
}

pull_code() {
  if [ "${STAYLINE_DEPLOY_REEXEC:-0}" != "1" ]; then
    log "Pulling origin/$GIT_BRANCH..."
    git_as_stayline "git fetch origin '$GIT_BRANCH' && git reset --hard 'origin/$GIT_BRANCH'"
    log "Now at $(sudo -u stayline git -C "$ROOT_DIR" log -1 --oneline)"
    # Bash loaded this script before pull — re-exec so deploy_backend/frontend use the new script.
    log "Reloading deploy script from pulled commit..."
    exec env STAYLINE_DEPLOY_REEXEC=1 bash "$ROOT_DIR/scripts/deploy-vps-production.sh"
  else
    log "Using deploy script at $(sudo -u stayline git -C "$ROOT_DIR" log -1 --oneline)"
  fi
}

ensure_db_ownership() {
  log "PostgreSQL ownership check..."
  bash "$ROOT_DIR/scripts/fix-postgres-ownership.sh"
}

install_gunicorn_systemd() {
  local fix_script="$ROOT_DIR/scripts/restart-gunicorn-vps.sh"
  if [ -f "$fix_script" ]; then
    log "Ensuring Gunicorn on 127.0.0.1:8001 (clear port + remove override)..."
    sudo /usr/bin/bash "$fix_script"
    return 0
  fi
  local src="$ROOT_DIR/backend/deploy/stayline-gunicorn.service"
  local dst="/etc/systemd/system/stayline-gunicorn.service"
  if [ ! -f "$src" ]; then
    return 0
  fi
  if [ ! -f "$dst" ] || ! grep -q '127.0.0.1:8001' "$dst" 2>/dev/null; then
    log "Installing stayline-gunicorn.service (TCP 127.0.0.1:8001)..."
    sudo cp "$src" "$dst"
    sudo /usr/bin/systemctl daemon-reload
  fi
}

wait_for_gunicorn_tcp() {
  local i
  for i in $(seq 1 30); do
    if curl -sf -H "Host: staylinebooking.com" "http://127.0.0.1:8001/api/health/" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  return 1
}

deploy_backend() {
  log "Backend: pip, migrate, collectstatic..."
  ensure_db_ownership
  install_gunicorn_systemd
  sudo -u stayline bash -lc "
    set -e
    cd '$ROOT_DIR/backend'
    source .venv/bin/activate
    pip install -r requirements.txt -q
    python manage.py migrate --noinput
    python manage.py collectstatic --noinput
  "
  log "Restarting stayline-gunicorn..."
  sudo systemctl restart stayline-gunicorn
  if ! wait_for_gunicorn_tcp; then
    echo "Gunicorn health check failed on http://127.0.0.1:8001/api/health/"
    sudo journalctl -u stayline-gunicorn -n 40 --no-pager || true
    exit 1
  fi
  log "Gunicorn health OK"
}

reload_nginx() {
  log "Reloading nginx..."
  sudo /usr/sbin/nginx -t
  sudo /usr/bin/systemctl reload nginx
}

health_check() {
  log "Health checks..."
  sleep 2
  if ! curl -sf -H "Host: staylinebooking.com" "http://127.0.0.1:8001/api/health/" >/dev/null; then
    echo "Local Gunicorn http://127.0.0.1:8001/api/health/ failed"
    sudo journalctl -u stayline-gunicorn -n 30 --no-pager || true
    exit 1
  fi
  local api_code
  api_code="$(curl -sf -o /dev/null -w '%{http_code}' "${HEALTH_URL}/api/health/" 2>/dev/null || echo 000)"
  if [ "$api_code" != "200" ]; then
    echo "Public API /api/health/ returned HTTP ${api_code} (expected 200)"
    echo "Run once as root: sudo bash scripts/fix-nginx-on-vps-now.sh"
    sudo tail -30 /var/log/nginx/error.log 2>/dev/null || true
    exit 1
  fi
  local home_code
  home_code="$(curl -sf -o /dev/null -w '%{http_code}' "${HEALTH_URL}/" 2>/dev/null || echo 000)"
  [ "$home_code" = "200" ] || { echo "Homepage HTTP $home_code"; exit 1; }
  log "Health OK"
}

install_mobile_npm() {
  local mobile_dir="$1"
  local mobile_cache="$mobile_dir/.cache"
  sudo -u stayline bash -lc "
    set -e
    cd '$mobile_dir'
    mkdir -p '$mobile_cache/tmp'
    export TMPDIR='$mobile_cache/tmp'
    export CI=1

    verify_expo() {
      test -f node_modules/expo/package.json
    }

    npm_clean_install() {
      rm -rf node_modules
      npm ci --no-audit --no-fund
    }

    log_install() { echo '[deploy][mobile] '"'\$*'"'; }

    log_install 'Removing stale node_modules (prevents npm tar ENOENT corruption)...'
    rm -rf node_modules

    log_install 'npm ci...'
    if ! npm ci --no-audit --no-fund; then
      log_install 'npm ci failed — clearing cache and retrying...'
      npm cache clean --force
      npm_clean_install
    elif ! verify_expo; then
      log_install 'expo missing after npm ci (partial install) — clearing cache and retrying...'
      npm cache clean --force
      npm_clean_install
    fi

    if ! verify_expo; then
      echo 'FATAL: node_modules/expo not present after npm ci.'
      echo 'Check disk space and inodes:'
      df -h '$mobile_dir' || true
      df -i '$mobile_dir' || true
      exit 1
    fi
    log_install 'npm dependencies OK (expo present)'
  "
}

deploy_frontend() {
  log "Frontend: npm ci + web:build..."
  local mobile_cache="$ROOT_DIR/mobile/.cache"
  local mobile_dir="$ROOT_DIR/mobile"
  sudo rm -rf /tmp/metro-* /tmp/haste-map-* 2>/dev/null || true
  sudo rm -rf "$mobile_dir/dist.old" "$mobile_dir/dist.build" "$mobile_dir/dist.new" 2>/dev/null || true
  # stayline must own mobile/ so rm -rf node_modules inside npm ci never hits permission errors
  sudo chown -R stayline:stayline "$mobile_dir" 2>/dev/null || true
  install_mobile_npm "$mobile_dir"
  sudo -u stayline bash -lc "
    set -e
    cd '$mobile_dir'
    mkdir -p '$mobile_cache/tmp'
    export TMPDIR='$mobile_cache/tmp'
    export CI=1
    export EXPO_PLATFORM=web
    EXPO_PUBLIC_API_URL='$EXPO_API_URL' \
    EXPO_PUBLIC_WEB_URL='$EXPO_WEB_URL' \
    npm run web:build
    if [ ! -d dist ]; then
      echo 'Expected mobile/dist after web:build'
      exit 1
    fi
    rm -rf dist.new
    mv dist dist.new
    rm -rf dist
    mv dist.new dist
    chmod -R u=rwX,g=rX,o=rX dist
  "
  log "Frontend dist swapped"
}

cleanup_success() {
  sudo rm -rf "$ROOT_DIR/mobile/dist.prev" "$ROOT_DIR/mobile/dist.old" "$ROOT_DIR/mobile/dist.new" 2>/dev/null || true
  trap - ERR
  ROLLBACK_ACTIVE=0
  log "Deploy succeeded at $(current_git_sha --short HEAD)"
  log "DB backup: $BACKUP_FILE"
}

main() {
  PREV_GIT_SHA="$(current_git_sha HEAD)"
  ROLLBACK_ACTIVE=1
  preflight
  if [ "${STAYLINE_DEPLOY_REEXEC:-0}" != "1" ]; then
    backup_database
    snapshot_frontend
  fi
  pull_code
  deploy_backend
  deploy_frontend
  reload_nginx
  health_check
  cleanup_success
}

main "$@"
