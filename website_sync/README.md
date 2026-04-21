# CardLock Website Sync

This sync agent reads the local `CardLock.mdb` database and sends new or changed records to your website API.

If your API is not ready yet, you can switch to CSV test mode and the agent will save events to CSV files instead of sending HTTP requests.

## What it syncs

- `GuestInfo`
- `CardInfo`
- `RoomInfo`

## How it works

1. Opens `CardLock.mdb` with the Access ODBC driver.
2. Reads the main business tables.
3. Compares each row with its last synced snapshot.
4. Sends only new or changed rows to your API.
5. Stores snapshots in a separate local state file.

## Files

- `agent.py`: sync service
- `config.example.json`: config template
- `requirements.txt`: Python packages
- **`Dockerfile`**: Linux agent with **MDBTools** ODBC (set `db_driver` to `MDBTools`, mount `CardLock.mdb` at `/data/CardLock.mdb`). See **`config.docker.example.json`** and **`docs/DOCKER_SYNC_AGENTS.md`** (repo root).

### Where does `CardLock.mdb` come from? (path is local, not from Docker Hub)

- The **`.mdb` file is created and updated by the CardLock / D801 software on the hotel PC** (or whatever machine runs the lock front-desk app). It is **not** part of the Git repo and **not** inside the Docker image built on GitHub.
- **Nothing “fetches” the path automatically:** you find the file in Explorer (or ask IT for the install folder), then put that **absolute path** in **`database_path`** for native runs, or in **`.env.agents` → `CARDLOCK_MDB_HOST_PATH`** when using `docker-compose.agents.yml` so Docker **bind-mounts** that file into the container as `/data/CardLock.mdb`.
- **Docker must run on a host that can see that file** — typically the **same Windows machine** where CardLock is installed, with Docker Desktop, **or** a path to a **network share** that is mounted on the Docker host.
- **Cloud VPS with no CardLock install:** the agent container cannot read a live `.mdb` unless you copy/sync the file there (usually a poor substitute for real-time locks). Prefer running **`website_sync` on the hotel PC** and pointing it at your **public HTTPS API**.

## Alternative: no separate agent (Stayline backend only)

If Django runs on the **same Windows PC** that has `CardLock.mdb`, you can skip this agent and use **direct MDB polling**:

1. Install **Microsoft Access Database Engine** (ODBC) and `pip install pyodbc` in `skyline_booking/backend`.
2. In `skyline_booking/.env`, set `CARDLOCK_DATABASE_PATH` to your `.mdb` (e.g. `D:/D801 Smart Locks System/CardLock.mdb`), same password/driver as above.
3. Run `python manage.py migrate door_locks` (includes metadata columns for card/room state).
4. Start **Celery worker + beat** with `CARDLOCK_INGEST_BEAT_INTERVAL_SECONDS=120`, **or** run `scripts/windows/run_cardlock_mdb_loop.bat` from the repo for a foreground loop every 120s.

The UI and APIs update from the same `DoorLock` rows; the **“CardLock sync (recent)”** feed still only fills when you use **HTTP ingest** (`website_sync` posting to `/api/integrations/cardlock/events/`).

## Setup

1. Install packages from `requirements.txt`.
2. Create `config.json` next to `agent.py` based on `config.example.json`.
3. Choose an output mode:

- `api`: send events to your website API
- `csv`: save events into CSV files for testing

4. If using `api`, set your real API URLs and auth header.
5. If using `csv`, set `csv_output_dir` to the folder where you want the files. The `api` block can stay unused.
6. **Stayline backend:** set `CARDLOCK_INGEST_SECRET` in `skyline_booking/.env` (same value as `Bearer` in `config.json`). Generate one:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

7. Run a dry pass first (from the **repository root**, not `skyline_booking/backend`):

```powershell
cd "E:\Project's\Sky-Line-Tours\Room-Booking"
python website_sync\agent.py --config website_sync\config.json --once --dry-run --verbose
```

Or `cd` into `website_sync` and run:

```powershell
cd website_sync
python agent.py --once --dry-run --verbose
```

8. Run a real sync pass:

```powershell
python website_sync\agent.py --config website_sync\config.json --once --verbose
```

9. Run continuously:

```powershell
python website_sync\agent.py --config website_sync\config.json --verbose
```

## Common errors (Windows)

- **`output_mode: csv`** with **`csv_output_dir`** / **`state_file`** on a drive or folder that does not exist (e.g. `D:\D801 Smart Locks System\...` on a PC without that path) causes `FileNotFoundError` when creating directories. Use **`output_mode: api`** for Stayline, and set **`state_file`** to **`state.json`** (stored next to `config.json`) and **`csv_output_dir`** to **`csv_out`** for local CSV mode.
- **`database_path`** must point to a real **`CardLock.mdb`** (copy the file locally and set the path if `D:` is missing).
- **`Authorization: Bearer ...`** in `config.json` must match **`CARDLOCK_INGEST_SECRET`** in `skyline_booking/.env` exactly.

## Event shape

Each request includes:

- `hotel_id`
- `device_id`
- `source`
- `source_table`
- `source_key`
- `event_type`
- `event_time`
- `data`

In CSV mode, each row contains the same metadata plus `data_json`, which stores the full event body as JSON.

## Current event types

These events support **operational visibility** (who was checked in, which cards were issued, how room status changed) so front-desk actions stay aligned with the PMS and lock system.

- Guests: `guest_checked_in`, `guest_checked_out`, `guest_updated`, `guest_deleted`
- Cards: `card_issued`, `card_status_changed`, `card_updated`, `card_deleted`
- Rooms: `room_snapshot`, `room_status_changed`, `room_updated`, `room_deleted`
