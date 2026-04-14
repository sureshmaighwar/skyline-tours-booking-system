#!/usr/bin/env bash
# Stayline auto-sync helper (Linux/macOS). Git repo root = skyline_booking/.
# Does not overwrite .env — merge auto_sync.env.snippet manually.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
BACKEND="$REPO_ROOT/backend"
# Scraper often lives in a sibling folder next to this repo (e.g. Room-Booking/booking.com_scraping).
SCRAPER_OUT="$REPO_ROOT/../booking.com_scraping/output/bookings_state.json"
SNIPPET="$SCRIPT_DIR/auto_sync.env.snippet"

echo "============================================"
echo "Stayline auto-sync — setup checks"
echo "============================================"
echo "Repo root:  $REPO_ROOT"
echo "Backend:    $BACKEND"
echo ""

if [[ ! -d "$BACKEND" ]]; then
  echo "ERROR: Backend not found at $BACKEND"
  exit 1
fi

cd "$BACKEND"

if [[ -f ".venv/bin/activate" ]]; then
  # shellcheck source=/dev/null
  source .venv/bin/activate
  echo "Using virtualenv: .venv"
else
  echo "WARN: No .venv found. Use: python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt"
fi

echo ""
echo "Installing Python dependencies (backend requirements)..."
pip install -q -r requirements.txt

echo ""
echo "Env template — merge into .env at repo root (skyline_booking/.env):"
echo "--------------------------------------------"
cat "$SNIPPET"
echo "--------------------------------------------"
echo ""

echo "Running migrations..."
python manage.py migrate --noinput

echo ""
if [[ -f "$SCRAPER_OUT" ]]; then
  echo "Checking Booking.com JSON: $SCRAPER_OUT"
  export SCRAPER_JSON_CHECK_PATH="$SCRAPER_OUT"
  python -c "import json, os; p=os.environ['SCRAPER_JSON_CHECK_PATH']; json.load(open(p, encoding='utf-8')); print('OK: valid JSON')"
  unset SCRAPER_JSON_CHECK_PATH
else
  echo "NOTE: Scraper output not found at $SCRAPER_OUT (optional if you use HTTP ingest only)"
fi

echo ""
echo "pyodbc (CardLock MDB on Windows only — expected to fail on many Linux installs):"
python -c "import pyodbc; print('OK: pyodbc available')" 2>/dev/null || echo "SKIP: pyodbc not installed or no ODBC driver (use website_sync HTTP ingest on Linux/Docker)"

echo ""
echo "============================================"
echo "Next steps"
echo "============================================"
echo "1. Edit skyline_booking/.env using scripts/auto_sync.env.snippet"
echo "2. Start Redis, then:"
echo "     celery -A config worker -l info"
echo "     celery -A config beat -l info --scheduler django_celery_beat.schedulers:DatabaseScheduler"
echo "3. Windows Task Scheduler:  scripts/windows/create_scheduled_tasks.ps1"
echo "4. Manual sync:"
echo "     python manage.py sync_booking_com"
echo "     python manage.py sync_cardlock_mdb"
echo ""
