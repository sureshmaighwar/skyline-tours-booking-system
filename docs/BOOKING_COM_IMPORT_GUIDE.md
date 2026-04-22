# Booking.com import guide (Stayline)

Imports use the **existing** Django models and OTA helpers (no schema changes). Spreadsheet parsing uses **xlrd** / **openpyxl** via `apps.bookings.booking_xls_import` — not pandas.

## Prerequisites

- Backend venv activated; dependencies from `backend/requirements.txt` installed.
- **Room resolution**: configure **Ota room mappings** in the admin app (drawer → *OTA room mappings*) or Django admin; the importer matches common Booking.com unit types (including “Single/Double/Twin Room with Private Bathroom”) to the first physical `Room` of that `RoomType`. If that `RoomType` has **no** `Room` rows but `BOOKING_COM_FALLBACK_ROOM_NUMBER` is set, the importer uses that fallback and logs a **warning** so you can add real rooms later. See `BOOKING_COM_XLS_IMPORT.md`.

## Ways to import

### 1. Admin UI (recommended)

Reservations screen → **Import Booking.com** → choose file → preview → confirm. Uses the same record builder and `upsert_reservation_from_record` as the CLI. The commit response includes **`row_results`** (per-row created/updated/skipped/error) and failed rows are logged at **WARNING** on the server (stack traces at DEBUG). Download the JSON report after import if anything failed.

### 2. Management command — `import_booking_com_xls`

```bash
cd backend
python manage.py import_booking_com_xls path/to/export.xls --dry-run
python manage.py import_booking_com_xls path/to/export.xls
# Defaults: create guest users + transaction rows; upsert existing Booking.com ids.
python manage.py import_booking_com_xls --no-create-users --no-create-transactions path/to/export.xls
python manage.py import_booking_com_xls --skip-existing path/to/export.xls   # insert-only (skip duplicate ids)
python manage.py import_booking_com_xls --force path/to/export.xls         # upsert when id exists (default; wins over --skip-existing)
python manage.py import_booking_com_xls path/to/export.xls --output-report import_report.json --verbose
```

- **`--output-report`**: JSON summary (counts, full `error_messages`, optional per-row OK lines when **`--verbose`**).
- **`--verbose`**: print one success line per row.

See `BOOKING_COM_XLS_IMPORT.md` for `BOOKING_COM_FALLBACK_ROOM_NUMBER` and analysis flags.

### 3. Management command — `import_booking_com_excel`

Alias-style command that reads **`.xls` / `.xlsx`** via the same pipeline:

```bash
python manage.py import_booking_com_excel path/to/file.xls path/to/file2.xlsx --dry-run
python manage.py import_booking_com_excel path/to/file.xls --output-report import_report.json
```

- **`--dry-run`**: parse and resolve only; no DB writes.
- **`--output-report`**: write a JSON summary (paths, counts, sample errors).

## Excel columns

Expected headers match the Booking.com export (e.g. Book number, Guest name(s), Check-in, Check-out, Status, Unit type, Price, …). Mapping and notes JSON are implemented in `booking_xls_import` / `ota_booking_com`.

## After import

- Verify counts in admin or Django shell (`Reservation` with `ota_reservation_id` / platform).
- If many rows skip with “Could not resolve a Room”, add mappings or set fallback room, then re-run.

## Related docs

- `BOOKING_COM_XLS_IMPORT.md` — CLI options, env vars, troubleshooting.
- `BOOKING_COM_SCRAPER_INTEGRATION.md` — scraper / sync (separate from Excel bulk import).
