# Booking.com auto-sync (Celery Beat + manual commands)

Stayline stores OTA rows on the existing **`Reservation`** model (`ota_source='booking.com'`, `ota_reservation_id`, guest fields in notes). **`OtaRoomMapping`** maps Booking room text to **`rooms.Room`**. There is no separate `OtaReservation` table.

## Prerequisites

- **PostgreSQL** migrated; **Redis** running if you use Celery.
- **`skyline_booking/.env`**: `BOOKING_COM_INGEST_SECRET` matches the scraper’s `API_BEARER_TOKEN` (or custom header) when using HTTP ingest.
- **Room mapping**: Django Admin → **Ota room mappings** (substring → room) so each Booking room string resolves to inventory.

## Path A — Scraper pushes JSON (HTTP)

The scraper’s `API_ENDPOINT_URL` points at `POST /api/integrations/booking-com/ingest/`. No file path is required on the backend. Run the scraper with `RUN_FOREVER=1` (or Task Scheduler) so it keeps posting.

## Path B — Backend polls `bookings_state.json` (Celery Beat)

1. Set in `.env`:

   - `BOOKING_COM_STATE_JSON_PATH` — absolute path to `booking.com_scraping/output/bookings_state.json`
   - `BOOKING_COM_INGEST_INTERVAL_SECONDS` — default **300** (5 minutes) if unset in code; override as needed.

2. Start worker + beat (from `backend/`):

   ```bash
   celery -A config worker -l info
   celery -A config beat -l info
   ```

3. Beat registers **`ingest-booking-com-json`** only when `BOOKING_COM_STATE_JSON_PATH` is non-empty.

The task **`apps.bookings.tasks.ingest_booking_com_from_file`** reads the file and calls **`ingest_payload`**. It skips quietly if the file is missing (e.g. scraper not written yet), logs results on success, and **retries up to 3 times** with a 5-minute delay on unexpected errors.

## Manual ingest (no Celery)

```bash
cd backend
python manage.py sync_booking_com
```

Uses `BOOKING_COM_STATE_JSON_PATH`, or pass `--path`. Same as:

```bash
python manage.py ingest_booking_com_json --path "E:/path/to/bookings_state.json"
```

## File watcher (alternative to Beat)

If you prefer not to run Celery, use **`run_booking_com_watcher`** (see `BOOKING_COM_SCRAPER_INTEGRATION.md`) or Windows Task Scheduler on `sync_booking_com` / `ingest_booking_com_json`.

## CardLock / door locks

Lock status is updated when **`website_sync`** POSTs to **`/api/integrations/cardlock/events/`**. Django does not read the MDB.

- Keep **`website_sync`** running continuously (or on a schedule).
- Set **`CARDLOCK_INGEST_SECRET`** on both sides.

Optional **`CARDLOCK_INGEST_BEAT_INTERVAL_SECONDS`** (default **120** in settings when > 0): schedules **`apps.door_locks.tasks.sync_door_lock_data`**, a **monitoring heartbeat** (counts and last inbound event). Set to **`0`** in `.env` to disable. This does **not** replace **`website_sync`**.

## Troubleshooting

| Symptom | Check |
|--------|--------|
| No new reservations | Scraper running; mappings in admin; API401 → secret mismatch; file path wrong for Beat |
| Rows skipped / errors in ingest result | `OtaRoomMapping` and `Room.room_number`; see `ota_booking_com` logs |
| Beat never runs | `BOOKING_COM_STATE_JSON_PATH` empty; Redis down; beat process not started |

See also **`BOOKING_COM_SCRAPER_INTEGRATION.md`**.
