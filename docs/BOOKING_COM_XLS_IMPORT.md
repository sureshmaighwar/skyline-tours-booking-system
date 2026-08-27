# Import Booking.com Excel exports (historical reservations)

Use this when you have **Booking.com extranet exports** (e.g. “Check-in with contact details”) as `.xls` or `.xlsx`, and you want rows in **`public.reservations`** with the same shape as JSON/API ingest (`ota_source=booking.com`, guest meta in `notes` JSON).

---

## How it maps to the database

| Concept | Table / column |
|--------|----------------|
| OTA channel | **`platforms`** — `Booking.com` (created automatically if missing) |
| Reservation | **`reservations`** — `room_id`, `platform_id`, `check_in`, `check_out`, `total_payment`, `actually_paid`, `confirmed`, `canceled`, `ota_source`, `ota_reservation_id` |
| Guest contact & OTA extras | **`reservations.notes`** — JSON after `___GUEST_CHECKOUT_JSON___` (same as scraper ingest) |
| Physical room | **`rooms`** — chosen via **`ota_room_mappings`** (substring match on room title) or numbers in parentheses in the room column, else **`BOOKING_COM_FALLBACK_ROOM_NUMBER`** |

We **do not** insert into `room_platforms` from these files; that table is for listing/price sync. Only **`reservations`** (+ existing `platforms` / `rooms`) are touched.

---

## Commands

```bash
cd skyline_booking/backend
# Optional: pip install -r ../requirements.txt
```

**Analyze column detection (no DB writes):**

```bash
python manage.py import_booking_com_xls --analyze path/to/export.xls
```

**Dry run (parse + show rows, no DB writes):**

```bash
python manage.py import_booking_com_xls --dry-run path/to/a.xls path/to/b.xls
```

**Import:**

```bash
python manage.py import_booking_com_xls path/to/a.xls path/to/b.xls
```

Duplicate **booking numbers** across two files update the same reservation (idempotent).

**Extra columns** (Booked by, Rooms count, Persons, Children’s ages, Commission %, Commission amount, Payment status / method, Remarks, Travel purpose, Device, Duration (nights), Cancellation date) are stored in **guest notes JSON** under `ota_*` keys (see `ota_booking_com._build_guest_meta`). **Canceled** rows are detected when the status contains `cancel` (e.g. `cancelled_by_guest`); **cancelation date** is set on the reservation when the sheet provides it.

Import both exports (example):

```bash
python manage.py import_booking_com_xls ^
  "E:/path/Room-Booking/Docs/Old_Reservations/Check-in with contact details 2025-04-14 to 2026-04-15.xls" ^
  "E:/path/Room-Booking/Docs/Old_Reservations/Check-in with contact details 2025-04-14 to 2026-04-15 (1).xls"
```

---

## Column headers (flexible)

The importer normalizes headers (case, spaces) and maps synonyms, including:

- Booking / reservation id, check-in, check-out, guest name, email, phone, room / unit, status, totals, currency, meal, property, adults/children, country, etc.

If a row is skipped, warnings explain missing check-in/out or unresolved room.

---

## Before importing

1. **Rooms** exist in **`rooms`** with correct **`room_number`** values.
2. **Admin → Ota room mappings** for your Booking.com room titles (or rely on numbers in parentheses in the export).
3. Set **`BOOKING_COM_FALLBACK_ROOM_NUMBER`** in `.env` only as a last resort for unmapped rows.

---

## See also

- [BOOKING_COM_IMPORT_GUIDE.md](BOOKING_COM_IMPORT_GUIDE.md) — short overview (CLI, admin UI, `import_booking_com_excel`, prerequisites).
- [BOOKING_COM_SCRAPER_INTEGRATION.md](BOOKING_COM_SCRAPER_INTEGRATION.md) — same guest meta model as the live scraper.
- [BOOKING_COM_AUTO_SYNC.md](BOOKING_COM_AUTO_SYNC.md) — ongoing JSON/HTTP sync.
