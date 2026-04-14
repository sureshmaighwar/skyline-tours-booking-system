# Auto-sync quick start (~5 minutes)

Goal: **Booking.com** JSON ingest + **CardLock** sync running on a schedule (Celery Beat **or** Windows Task Scheduler), with Redis and Django configured.

Git repository root is **`skyline_booking/`** (this folder). The Booking.com scraper often lives in a **sibling** directory (e.g. `../booking.com_scraping/`); set `BOOKING_COM_STATE_JSON_PATH` to the real absolute path on your machine.

---

## 1) Configure environment (2 minutes)

1. Copy variable names from **`scripts/auto_sync.env.snippet`** into **`.env`** at the repo root (`skyline_booking/.env`) and fill in real paths and secrets.
2. Minimum for file-based Booking.com ingest:
   - `BOOKING_COM_STATE_JSON_PATH` — absolute path to your `bookings_state.json` (e.g. next to repo: `../booking.com_scraping/output/bookings_state.json`)
   - `BOOKING_COM_INGEST_INTERVAL_SECONDS=300` (optional; default is 300)
3. For door locks pick **one** (or both):
   - **HTTP:** `CARDLOCK_INGEST_SECRET` (same as `website_sync`) — works everywhere, including Docker.
   - **Direct MDB (Windows):** `CARDLOCK_DATABASE_PATH`, `CARDLOCK_ODBC_DRIVER`, `pyodbc`, Access Database Engine.
4. Redis (required for Celery):
   - `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND` (see `.env.example`)

---

## 2) Run setup helper (1 minute)

**Windows** (from `skyline_booking/`):

```bat
scripts\setup_auto_sync.bat
```

**Linux / macOS** (from `skyline_booking/`):

```bash
chmod +x scripts/setup_auto_sync.sh
./scripts/setup_auto_sync.sh
```

The scripts install backend requirements, run migrations, print the env snippet, and do quick checks. They **do not** overwrite `.env`.

---

## 3) Start Redis

Local install or Docker — see [REDIS_SETUP_WINDOWS.md](REDIS_SETUP_WINDOWS.md) and `skyline_booking/docker-compose.yml` (service `redis`).

---

## 4) Start Celery worker + beat (1 minute)

**Two terminals**, `skyline_booking/backend`, virtualenv activated:

```bash
celery -A config worker -l info
```

```bash
celery -A config beat -l info --scheduler django_celery_beat.schedulers:DatabaseScheduler
```

On Windows you normally **do not** need `--pool=solo`; `config/celery.py` sets solo automatically.

---

## 5) Verify (1 minute)

- **Admin → Reservations** — rows with `ota_source` / Booking.com metadata after ingest.
- **Admin → Door locks** — status / `last_accessed` after HTTP or MDB sync.
- **Admin dashboard → System health** — Celery broker + workers healthy.
- **Admin → Django Celery Results → Task results** — successful runs of `ingest_booking_com_from_file` and `sync_door_lock_data`.

Details: [AUTO_SYNC_MONITORING.md](AUTO_SYNC_MONITORING.md).

---

## Alternatives to Celery Beat (Windows)

After `.env` is correct, run **PowerShell as Administrator**:

```powershell
cd <REPO>\scripts\windows
Set-ExecutionPolicy -Scope Process Bypass
.\create_scheduled_tasks.ps1
```

This creates scheduled tasks that run `manage.py sync_booking_com` and `manage.py sync_cardlock_mdb` on a 5-minute / 2-minute cadence. You still need Redis + a **Celery worker** if other features depend on it; for **only** these two commands, the scheduled tasks alone may be enough.

---

## Docker

From **`skyline_booking/`**, merge the scraper mount overlay:

```bash
docker compose -f docker-compose.yml -f docker-compose.sync.yml up -d
```

See comments in `docker-compose.sync.yml` for CardLock: prefer **HTTP ingest** in containers; MDB + ODBC is usually Windows-only.

---

## Docs map

| Topic | Document |
|--------|-----------|
| Booking.com file + HTTP | [BOOKING_COM_AUTO_SYNC.md](BOOKING_COM_AUTO_SYNC.md), [BOOKING_COM_SCRAPER_INTEGRATION.md](BOOKING_COM_SCRAPER_INTEGRATION.md) |
| CardLock / website_sync | [DOOR_LOCK_AUTO_SYNC.md](DOOR_LOCK_AUTO_SYNC.md) |
| Monitoring | [AUTO_SYNC_MONITORING.md](AUTO_SYNC_MONITORING.md) |
