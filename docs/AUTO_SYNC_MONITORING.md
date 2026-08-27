# Auto-sync monitoring (Booking.com + door locks)

This project syncs **Booking.com** reservations from the scraper JSON (or HTTP ingest) and **CardLock** door-lock data via **HTTP ingest** (`website_sync`) and/or an optional **direct MDB poll** on Windows (`CARDLOCK_DATABASE_PATH` + pyodbc).

Deep dives: [BOOKING_COM_AUTO_SYNC.md](BOOKING_COM_AUTO_SYNC.md), [BOOKING_COM_SCRAPER_INTEGRATION.md](BOOKING_COM_SCRAPER_INTEGRATION.md), [DOOR_LOCK_AUTO_SYNC.md](DOOR_LOCK_AUTO_SYNC.md).

---

## Celery / worker visibility

### Docker

```bash
docker compose logs -f celery
docker compose logs -f celery-beat
```

### Local (Windows / Linux / macOS)

Run the worker in a terminal and watch stdout. On Windows the app defaults the pool to **solo** (see `backend/config/celery.py`); on Linux the default prefork pool is fine.

```bash
cd skyline_booking/backend
celery -A config worker -l info
```

Beat (separate terminal):

```bash
cd skyline_booking/backend
celery -A config beat -l info --scheduler django_celery_beat.schedulers:DatabaseScheduler
```

There is no dedicated `logs/celery.log` file in default settings; logs go to the console unless you add a file handler.

---

## Scheduled tasks (Celery Beat)

When configured, Beat runs:

| Beat key | Task | When |
|----------|------|------|
| `ingest-booking-com-json` | `apps.bookings.tasks.ingest_booking_com_from_file` | Every `BOOKING_COM_INGEST_INTERVAL_SECONDS` (default **300**) if `BOOKING_COM_STATE_JSON_PATH` is set |
| `sync-door-lock-ingest-heartbeat` | `apps.door_locks.tasks.sync_door_lock_data` | Every `CARDLOCK_INGEST_BEAT_INTERVAL_SECONDS` (default **120**) if &gt; **0** |

Inspect periodic tasks in **Admin → Django Celery Beat → Periodic tasks** (if entries were created in the database).

---

## Task results (django-celery-results)

If `django_celery_results` is enabled (default in this project):

1. Open **Admin → Django Celery Results → Task results**.
2. Filter by task name, for example:
   - `apps.bookings.tasks.ingest_booking_com_from_file`
   - `apps.door_locks.tasks.sync_door_lock_data`
3. Check **date_done**, **status**, and **result** / traceback.

---

## Admin dashboard — system health

**Admin dashboard → System health** includes **Celery** status (broker reachable, workers online). If the broker is down or no workers are connected, auto-sync cannot run.

---

## Database checks (Django shell)

```bash
cd skyline_booking/backend
python manage.py shell
```

**Latest Booking.com-backed reservation** (adjust filter as needed):

```python
from apps.bookings.models import ReservationReservation.objects.filter(ota_source__iexact="booking.com").order_by("-updated_at").first()
```

**Door locks** (`DoorLock` has `last_accessed` and `status`, not a generic `updated_at`):

```python
from apps.door_locks.models import DoorLock
DoorLock.objects.order_by("-last_accessed").first()
```

---

## Alerts

Dedicated env vars such as `SYNC_FAILURE_EMAIL` are **not** implemented in this codebase. Use:

- **System health** alerts on the admin dashboard.
- **Task results** in Django admin for failed Celery tasks.
- External monitoring on your process manager (Docker restart policies, Windows Task Scheduler history, etc.).

---

## Troubleshooting

### Booking.com ingest

1. Confirm `BOOKING_COM_STATE_JSON_PATH` points at the same file the scraper writes (`booking.com_scraping/output/bookings_state.json`), or use HTTP ingest with `BOOKING_COM_INGEST_SECRET`.
2. Validate JSON (syntax) and that the file updates after a scraper run.
3. Configure **Ota room mappings** and rooms so guests map to real rooms (see scraper integration doc).
4. Run manually: `python manage.py sync_booking_com` (optional `--path`).

### Door locks

1. **HTTP path (recommended in Docker / Linux):** `website_sync` → `/api/integrations/cardlock/events/` with matching `CARDLOCK_INGEST_SECRET`.
2. **MDB path (Windows):** `CARDLOCK_DATABASE_PATH`, Microsoft Access Database Engine, **64-bit** Python matching the driver, and `pyodbc`.
3. Run manually: `python manage.py sync_cardlock_mdb`.
4. From shell: `from apps.door_locks.tasks import sync_door_lock_data; sync_door_lock_data()`.

### Manual sync commands

```bash
cd skyline_booking/backend
python manage.py sync_booking_com
python manage.py sync_cardlock_mdb
```

### Windows without Celery Beat

Use **Task Scheduler** with the repo scripts:

`skyline_booking/scripts/windows/create_scheduled_tasks.ps1` (run elevated). It schedules batch files that call the same management commands.

---

## See also

- [AUTO_SYNC_QUICKSTART.md](AUTO_SYNC_QUICKSTART.md) — copy-paste setup flow
- [REDIS_SETUP_WINDOWS.md](REDIS_SETUP_WINDOWS.md) — Redis for Celery on Windows
