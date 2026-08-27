# Commit manifest — April 2026 (Booking.com OTA, CardLock auto-sync, mobile admin)

Use this document when committing and pushing to GitHub so every area has a **clear, reviewable history**. Your repo root for git is **`skyline_booking/`** (the folder that contains `backend/`, `mobile/`, `docs/`).

**Remote (from [GIT_PUSH_GUIDE.md](GIT_PUSH_GUIDE.md)):** `https://github.com/sureshbarach2001/skyline-tours-booking-system.git`

---

## Before you commit

1. Open a terminal **from `skyline_booking/`** (if the path has an apostrophe, use quotes: `cd "E:\Project's\...\skyline_booking"`).
2. Confirm Celery Beat SQLite junk is **not** tracked (should be ignored after `.gitignore` update):

   ```bash
   git status
   ```

   If `backend/celerybeat-schedule-shm` or `backend/celerybeat-schedule-wal` still appear, remove from index:

   ```bash
   git rm --cached backend/celerybeat-schedule-shm backend/celerybeat-schedule-wal 2>nul
   ```

3. Ensure **no secrets** in commits (only `.env.example`, not `.env`).

---

## Option A — One comprehensive commit (recommended for a single “release” push)

This message lists **what changed and why** by area. Paste the body into your editor when `git commit` opens, or use `-m` for subject and `-F` for body file.

**Subject line:**

```text
feat: Booking.com OTA ingest, CardLock sync, admin/mobile updates (Apr 2026)
```

**Body (file-by-file / area explanations):**

```text
BOOKINGS — OTA (Booking.com)
- backend/apps/bookings/ota_booking_com.py: ingest service mapping scraper JSON → Reservation + guest meta.
- backend/apps/bookings/integrations_views.py: authenticated HTTP ingest endpoint for scraper POSTs.
- backend/apps/bookings/tasks.py: Celery task ingest_booking_com_from_file; Beat schedule via settings when BOOKING_COM_STATE_JSON_PATH is set.
- backend/apps/bookings/management/commands/sync_booking_com.py: manual CLI sync from JSON path or env.
- backend/apps/bookings/management/commands/run_booking_com_watcher.py: optional file watcher for non-Celery setups.
- backend/apps/bookings/management/commands/ingest_booking_com_json.py: helper command for JSON ingest workflows.
- backend/apps/bookings/migrations/0005_ota_booking_com.py: DB changes for OTA fields / mappings as per model updates.
- backend/apps/bookings/models.py, admin.py, serializers.py: OTA columns, admin, API exposure for reservations.

DOOR LOCKS — CardLock / MDB / HTTP
- backend/apps/door_locks/tasks.py: sync_door_lock_data (heartbeat + optional MDB poll).
- backend/apps/door_locks/cardlock_mdb_poll.py: RoomInfo ODBC poll when CARDLOCK_DATABASE_PATH is set (Windows).
- backend/apps/door_locks/management/: management command sync_cardlock_mdb.
- backend/apps/door_locks/migrations/0002_create_lock_tables_if_missing.py: ensure door_lock tables exist when DB predates models.
- backend/apps/door_locks/admin_api.py, admin.py, urls.py: admin/API wiring for lock ingest and listings.
- backend/scripts/door_lock_sync_service.py: optional long-running sync helper documentation entry point.

CONFIG / INTEGRATIONS
- backend/config/settings.py: BOOKING_COM_*, CARDLOCK_*, Celery beat entries for ingest + door-lock heartbeat.
- backend/config/urls.py: routes for Booking.com and CardLock integration views.
- backend/requirements.txt: dependencies for OTA/sync stack (e.g. pyodbc if added).

ACCOUNTS / CONTACT
- backend/apps/accounts/migrations/: removed 0000_sqlite_bootstrap; adjusted 0001_initial for single migration path.
- backend/apps/contact/migrations/0002_*: model Meta/options alignment.

ADMIN APP
- backend/apps/admin/filters.py, serializers.py, views.py: filters/serializers/views updates (e.g. reservation or health-related).

MOBILE — reservations & navigation
- mobile/app/(account)/booking/[id].tsx: booking detail UX.
- mobile/app/(admin)/reservations/*: admin reservation list/detail for OTA-friendly display.
- mobile/app/(tabs)/_layout.tsx, mobile/app/_layout.tsx: navigation shell updates.
- mobile/src/components/layout/Header.tsx, MobileNavDrawer.tsx, navConfig.ts: drawer/header/nav config.
- mobile/src/components/ui/ReservationCard.tsx: card fields for OTA/source display.
- mobile/src/lib/types.ts, services/*.ts: API types and admin/reservation service calls.
- mobile/src/utils/openExternalUrl.ts: open extranet/OTA links safely.
- mobile/src/i18n/locales/en|ar|ur/translation.json: strings for new UI.

DOCUMENTATION
- docs/BOOKING_COM_AUTO_SYNC.md, BOOKING_COM_SCRAPER_INTEGRATION.md: Booking.com pipeline.
- docs/DOOR_LOCK_AUTO_SYNC.md: CardLock HTTP + MDB + Celery.
- docs/AUTO_SYNC_QUICKSTART.md, AUTO_SYNC_MONITORING.md: copy-paste setup and monitoring.
- docs/DOCUMENTATION_MAP.md, docs/README.md: index updates.
- docker-compose.sync.yml: optional compose overlay mounting scraper JSON into containers.

SCRIPTS (inside repo: skyline_booking/scripts/)
- setup_auto_sync.sh, setup_auto_sync.bat, auto_sync.env.snippet: env template and setup checks (paths assume git root = skyline_booking).
- windows/*.bat, create_scheduled_tasks.ps1: Task Scheduler wrappers calling manage.py sync_booking_com and sync_cardlock_mdb.

ENV TEMPLATE
- .env.example: BOOKING_COM_*, CARDLOCK_*, Celery/redis hints for auto-sync.
```

**Commands:**

```bash
git add -A
git status   # review
git commit -F docs/COMMIT_BODY_OTA_2026.txt
git push origin main
```

Or double-click **`push_to_github.bat`** in `skyline_booking/` (uses the same commit message file).

---

## Option B — Multiple commits (finer history)

Run from `skyline_booking/` in this order; adjust paths if some files are missing.

1. **docs + compose + parent scripts** (if `../scripts` lives outside this repo, commit only what exists inside `skyline_booking`)

 ```bash
   git add docs/ docker-compose.sync.yml .gitignore
   git commit -m "docs: OTA auto-sync guides, monitoring, compose overlay; ignore Celery Beat WAL files"
   ```

2. **backend bookings + door_locks + config**

   ```bash
   git add backend/apps/bookings backend/apps/door_locks backend/config backend/requirements.txt backend/scripts/door_lock_sync_service.py
   git commit -m "feat(backend): Booking.com ingest API/tasks and CardLock MDB/HTTP sync"
   ```

3. **backend accounts, contact, admin**

   ```bash
   git add backend/apps/accounts backend/apps/contact backend/apps/admin
   git commit -m "fix(backend): migrations and admin filters/serializers for OTA rollout"
   ```

4. **mobile**

   ```bash
   git add mobile/
   git commit -m "feat(mobile): admin reservations and OTA-friendly booking UI + i18n"
   ```

5. **env example**

   ```bash
   git add .env.example
   git commit -m "chore(env): document BOOKING_COM and CARDLOCK variables in .env.example"
   ```

6. **Parent repo Room-Booking** — only if `Room-Booking` is a **separate** git repo:

   ```bash
   cd ..
   git add scripts README.md
   git commit -m "chore: auto-sync setup scripts and README links"
   git push
   ```

Then `git push origin main` from `skyline_booking/`.

---

## After push

- Open GitHub and confirm **Files changed** match expectations.
- CI (if any) should run on `main`.
- Tag optionally: `git tag -a v3.2.0 -m "OTA Booking.com + CardLock auto-sync"` && `git push origin v3.2.0`.

---

## Note on this workspace

If Cursor’s integrated terminal fails on paths containing **`'`**, use **Command Prompt** and:

```cmd
cd /d "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking"
git status
```

Or stay in any directory and run (Python passes the repo path safely):

```cmd
python "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking\git_helper.py" status -sb
python "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking\git_helper.py" add -A
python "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking\git_helper.py" commit -F docs\COMMIT_BODY_OTA_2026.txt
python "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking\git_helper.py" push origin main
```
