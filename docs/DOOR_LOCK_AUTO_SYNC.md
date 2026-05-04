# Door-lock auto-sync (CardLock MDB + Stayline)

Stayline can receive CardLock data in **two** ways:

1. **HTTP ingest (recommended with `website_sync`)** — `website_sync/agent.py` reads the MDB and POSTs to `/api/integrations/cardlock/events/`. Configure `CARDLOCK_INGEST_SECRET` on both sides.
2. **Direct MDB poll (optional, recommended on the PC that has `CardLock.mdb`)** — Django reads **`[RoomInfo]`** and **`[CardInfo]`** with **pyodbc** when `CARDLOCK_DATABASE_PATH` is set (same columns as `website_sync/agent.py`). It upserts `DoorLock` by matching `RoomNo` → `rooms.Room.room_number`, sets **room state** from RoomInfo (`room_status_mdb`), and fills **card holder / card status / masked card id** from the latest relevant CardInfo row per room. Run migration **`door_locks.0003_door_lock_mdb_metadata`** so those columns exist.

You can use **either** HTTP ingest or **direct MDB poll**, or **both** on different machines (avoid duplicate polling of the same `.mdb` from two processes unless intentional).

## Database tables (`door_lock`, `access_log`)

These models use **`managed = False`**, so Django does not create them unless you either load **`docs/Database/FinalDB.sql`** or apply migrations.

**First-time setup (recommended):**

```bash
cd skyline_booking/backend
python manage.py migrate door_locks
```

Migration **`0002_create_lock_tables_if_missing`** creates `door_lock`, `access_log`, and `door_locks_cardlockinboundevent` with **`CREATE TABLE IF NOT EXISTS`** (safe if you already have them from SQL).

## Prerequisites (MDB poll)

- Windows path to **`CardLock.mdb`** (or a copy).
- **Microsoft Access Database Engine** / ODBC driver: `Microsoft Access Driver (*.mdb, *.accdb)`.
- `pip install pyodbc` (listed in backend `requirements.txt`).
- **`rooms.Room`** rows with `room_number` matching CardLock **`RoomNo`** (case-insensitive).

## Align Stayline rooms with CardLock `RoomNo`

If `sync_cardlock_mdb` / the door-lock loop logs **“no Stayline room for RoomNo=…”**, those numbers exist in CardLock but not in `public.rooms`. Create them in bulk from the same MDB:

```bash
cd skyline_booking/backend
python manage.py seed_rooms_from_cardlock_mdb --dry-run
python manage.py seed_rooms_from_cardlock_mdb
python manage.py sync_cardlock_mdb
```

`seed_rooms_from_cardlock_mdb` reads `[RoomInfo]` (same path as `CARDLOCK_DATABASE_PATH`, or pass `--mdb "E:/path/CardLock.mdb"`). It creates **only missing** rooms: `room_number` ← `RoomNo`, `floor_number` ← `FlrNo`, `websites_price_per_night` ← `Price`, with safe defaults for capacity and area. **CardLock `sType`** (e.g. `Standard`) is **mapped** to Stayline’s allowed `room_type.type` values only: `Single`, `Double`, `Twin`, `Suite`, `Apartment`, `Deluxe`, `Premium` (PostgreSQL `room_type_type_check`); the original label is appended to `room_name` when it differs. Existing Stayline rooms are left unchanged. Then run **`sync_cardlock_mdb`** again so every matching room gets a `door_lock` row.

## Environment (`skyline_booking/.env`)

```env
CARDLOCK_INGEST_SECRET=... # for HTTP ingest from website_sync
CARDLOCK_DATABASE_PATH=D:/path/CardLock.mdb # optional: Django MDB poll
CARDLOCK_DATABASE_PASSWORD=                  # set in .env only if your MDB is password-protected
CARDLOCK_ODBC_DRIVER=Microsoft Access Driver (*.mdb, *.accdb)
# Celery Beat: interval seconds; 0 = disable beat task
CARDLOCK_INGEST_BEAT_INTERVAL_SECONDS=120
```

## Celery Beat + worker

From `skyline_booking/backend`:

```bash
celery -A config worker -l info
celery -A config beat -l info
```

Task: **`apps.door_locks.tasks.sync_door_lock_data`** — runs **`run_door_lock_sync_cycle()`**:

- If `CARDLOCK_DATABASE_PATH` is set → poll **`RoomInfo`** and upsert **`DoorLock`** (`OffLine` → `inactive`, else `active`).
- Always returns **heartbeat** stats (HTTP ingest row counts, `CARDLOCK_INGEST_SECRET` configured, etc.).

Retries on unexpected errors (e.g. ODBC failure) up to **3** times with **120s** countdown. Failed runs **do not** mass-mark locks offline.

## Manual / Task Scheduler (no Celery)

```bash
cd skyline_booking/backend
python manage.py sync_cardlock_mdb
```

**Foreground loop** (every 120s):

```bash
cd skyline_booking/backend
python scripts/door_lock_sync_service.py run-loop
```

## Windows service (`pywin32`)

Installing or starting a Windows service requires an **elevated** shell (Run PowerShell / CMD **as Administrator**). If you see **Access is denied (5)**, use Task Scheduler instead, or run:

```bash
python scripts/door_lock_sync_service.py run-loop
```

(no admin rights needed).

```bash
cd skyline_booking/backend
pip install pywin32
python scripts/door_lock_sync_service.py install
python scripts/door_lock_sync_service.py start
```

The service runs `manage.py sync_cardlock_mdb` on the same interval. Uninstall: `python scripts/door_lock_sync_service.py remove`.

## Admin HTTP API (JWT + lock admin role)

Base path: **`/api/locks/`** (same auth as other app APIs).

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/locks/admin/stats/` | Totals, active/inactive/error, low battery, today’s access/failures |
| GET | `/api/locks/admin/<lock_id>/access-logs/` | Last 50 `AccessLog` rows for a lock |
| POST | `/api/locks/admin/sync-now/` | Run one sync cycle **synchronously** |
| POST | `/api/locks/admin/sync-async/` | Queue **`sync_door_lock_data`** on Celery |

Existing **`DoorLockViewSet`** actions (`unlock`, `access_logs`, etc.) remain under `/api/locks/<pk>/…`.

## Django admin

**Door locks** and **Access logs** are registered in `apps/door_locks/admin.py` (filters include room floor).

## Troubleshooting

| Issue | What to check |
|--------|----------------|
| ODBC / driver errors | Access Engine installed; `CARDLOCK_ODBC_DRIVER`;32-bit vs 64-bit Python vs driver |
| No rows updated | `RoomNo` vs `room_number`; path to real `.mdb`; password |
| HTTP ingest 401 | `CARDLOCK_INGEST_SECRET` mismatch |
| Beat does nothing | `CARDLOCK_INGEST_BEAT_INTERVAL_SECONDS=0`; Redis; worker not running |

See also **`website_sync/README.md`**, **[BOOKING_COM_AUTO_SYNC.md](BOOKING_COM_AUTO_SYNC.md)** (Booking.com is separate), and **[AUTO_SYNC_QUICKSTART.md](AUTO_SYNC_QUICKSTART.md)** for end-to-end env + Celery/Task Scheduler setup.
