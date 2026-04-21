# Auto-sync quick start (~5 minutes)

Goal: **Booking.com** JSON ingest + **CardLock** sync running on a schedule (Celery Beat **or** Windows Task Scheduler), with Redis and Django configured.

Git repository root is **`skyline_booking/`** (this folder). The Booking.com scraper lives at **`booking.com_scraping/`** inside the same repo; for file-based ingest set `BOOKING_COM_STATE_JSON_PATH` to the real absolute path of `booking.com_scraping/output/bookings_state.json` on your machine (or use HTTP ingest from the scraper and leave the path empty).

---

## When the website is live: how Booking.com + door-lock data keeps coming

Deploying the **frontend** (static site) only shows your UI. Reservations and locks update in the database because the **backend** receives data on a **schedule** or on **every sync cycle**. Think of three pieces:

| Piece | Role |
|--------|------|
| **Your server (VPS / Docker)** | Runs **Django API**, **PostgreSQL**, **Redis**, **Celery worker**, **Celery Beat**. Beat triggers tasks that import Booking JSON (if you use file mode) and run door-lock sync. |
| **Booking.com pipeline** | The **`booking.com_scraping`** app (Python) is **not** inside the website container. It must run **somewhere** that can read Gmail and (usually) open the Booking extranet — often an **always-on office PC** or a small Windows VM. It either **POSTs JSON** to your live API or writes a file that the server reads. |
| **Door locks (CardLock)** | Same idea: **`website_sync`** (or Django’s MDB poll on Windows) must run where **`CardLock.mdb`** (or your lock vendor’s data) is available. The cleanest setup for a **Linux** cloud server is **HTTP ingest**: a small agent POSTs events to your API using `CARDLOCK_INGEST_SECRET`. |

```mermaid
flowchart LR
  subgraph office["Office PC or Windows VM always on"]
    BC[booking.com_scraping]
    WS[website_sync]
  end
  subgraph cloud["Your deployed server Docker"]
    API[Django API]
    CW[Celery worker]
    BT[Celery Beat]
    DB[(PostgreSQL)]
  end
  BC -->|"HTTPS POST /api/integrations/booking-com/ingest/"| API
  WS -->|"HTTPS POST /api/integrations/cardlock/events/"| API
  BT --> CW
  CW --> API
  API --> DB
```

### Recommended setup when `https://your-domain.com` is production

1. **On the server** — use `docker-compose.hub.yml` (or your compose) with **all** of: `db`, `redis`, `web`, `celery`, `celery-beat`, and optionally `frontend`.  
   - Set **`BOOKING_COM_INGEST_SECRET`** and **`CARDLOCK_INGEST_SECRET`** in `.env` (same values you will put in the scraper / `website_sync` configs).  
   - Ensure **`ALLOWED_HOSTS`**, **HTTPS**, and **CORS** allow your public frontend origin.

2. **Booking.com data — pick one pattern:**

   - **A — Push (simplest for cloud):** On the office PC, in `booking.com_scraping/.env`, set  
     `API_ENDPOINT_URL=https://your-domain.com/api/integrations/booking-com/ingest/`  
     and `API_BEARER_TOKEN=<same as BOOKING_COM_INGEST_SECRET>`.  
     Run the scraper in a loop (`RUN_FOREVER=1` + `POLL_INTERVAL_SECONDS` — see scraper README). Each cycle ends with an HTTP POST to your live API; **no shared folder needed** on the server.

   - **B — JSON file + Celery:** Scraper writes `bookings_state.json` on a machine that **also** runs Docker and mounts that file (see `docker-compose.sync.yml`). Celery Beat calls `ingest_booking_com_from_file` on an interval. Use this when the scraper and Docker live on the **same host**.

3. **Door-lock data — pick one pattern:**

   - **A — HTTP (best if API is on Linux):** Run **`website_sync`** on the Windows PC that sees CardLock data. Point it at `https://your-domain.com` and use the same **`CARDLOCK_INGEST_SECRET`** as Django. See [DOOR_LOCK_AUTO_SYNC.md](DOOR_LOCK_AUTO_SYNC.md) and [BOOKING_COM_SCRAPER_INTEGRATION.md](BOOKING_COM_SCRAPER_INTEGRATION.md) §7.1.

   - **B — Direct MDB on Windows server:** Set `CARDLOCK_DATABASE_PATH` on a **Windows** host running Django/Celery (not typical inside pure Linux containers). Use **`sync_cardlock_mdb`** / Beat / `door_lock_sync_service.py` as in [DOOR_LOCK_AUTO_SYNC.md](DOOR_LOCK_AUTO_SYNC.md).

4. **Never skip Celery on production** if you rely on Beat for file ingest or `sync_door_lock_data`. Redis + worker + beat must stay **up** 24/7.

5. **Monitoring:** Use [AUTO_SYNC_MONITORING.md](AUTO_SYNC_MONITORING.md) — check Django admin task results and door-lock stats so you notice if the office PC stops or secrets break.

**Short answer:** Website deploy = user-facing app. **Continuous data** = backend + Celery **plus** separate **sync programs** (scraper + `website_sync`) running on a machine that can reach both your **data sources** (Gmail, Booking, locks) and your **public API** over HTTPS.

---

## 1) Configure environment (2 minutes)

1. Copy variable names from **`scripts/auto_sync.env.snippet`** into **`.env`** at the repo root (`skyline_booking/.env`) and fill in real paths and secrets.
2. Minimum for file-based Booking.com ingest:
   - `BOOKING_COM_STATE_JSON_PATH` — absolute path to your `bookings_state.json` (e.g. inside repo: `.../skyline_booking/booking.com_scraping/output/bookings_state.json`)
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

## Docker and what “deploy” means for integrations

- **Frontend image** (`docker/frontend/Dockerfile`) is only the **Expo web static bundle + nginx**. It does **not** run Booking.com scraping, `website_sync`, or CardLock MDB readers.
- **`booking.com_scraping/`** and **`website_sync/`** are **separate Python apps**. In production they usually run on a **Windows host** (or any machine that can reach Gmail, the Booking extranet, and/or `CardLock.mdb`) and talk to Django over **HTTP**:
  - Scraper → `POST /api/integrations/booking-com/ingest/` (or write `bookings_state.json` for Celery to poll).
  - `website_sync` → `POST /api/integrations/cardlock/events/` with `X-Cardlock-Ingest-Key`.
- **Your Docker stack** (`docker-compose.hub.yml` or `docker-compose.yml` + **Redis**) should run **`web` + `celery` + `celery-beat`** so Beat tasks can ingest JSON and run `sync_door_lock_data` on a schedule. Configure `.env` (see `scripts/auto_sync.env.snippet`).
- **CardLock `.mdb` inside Linux containers** is awkward (ODBC / Access). Prefer **HTTP ingest** from `website_sync` on Windows, or host-only MDB polling — see [DOOR_LOCK_AUTO_SYNC.md](DOOR_LOCK_AUTO_SYNC.md).

From **`skyline_booking/`**, to mount the scraper JSON into the same machine as Celery (scraper still runs separately on the host):

```bash
docker compose -f docker-compose.yml -f docker-compose.sync.yml up -d
```

See comments in `docker-compose.sync.yml` for paths and CardLock notes.

---

## Docs map

| Topic | Document |
|--------|-----------|
| Booking.com file + HTTP | [BOOKING_COM_AUTO_SYNC.md](BOOKING_COM_AUTO_SYNC.md), [BOOKING_COM_SCRAPER_INTEGRATION.md](BOOKING_COM_SCRAPER_INTEGRATION.md) |
| CardLock / website_sync | [DOOR_LOCK_AUTO_SYNC.md](DOOR_LOCK_AUTO_SYNC.md) |
| Monitoring | [AUTO_SYNC_MONITORING.md](AUTO_SYNC_MONITORING.md) |
