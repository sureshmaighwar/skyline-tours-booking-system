# Booking.com scraper ↔ Stayline (`skyline_booking`) integration

This document explains how the **`booking.com_scraping`** project works, what data it produces, how that maps to **`skyline_booking`**, and how to run and wire everything safely.

---

## 1. Important clarification: what is being scraped?

The folder **`booking.com_scraping`** is **not** a public Booking.com hotel search scraper. It is a **property-host (extranet) workflow**:

1. **Gmail (OAuth2 + IMAP)** — scans mail from `booking.com` for reservation emails.
2. **Link extraction** — finds extranet URLs like  
   `https://admin.booking.com/hotel/hoteladmin/extranet_ng/manage/booking.html?res_id=...`
3. **Authenticated fetch** — with **your** Booking session cookies (browser or pasted header), opens each reservation page.
4. **HTML parsing** — reads embedded `window.__GOLEM__` JSON (Booking’s internal “reservation details” payload).
5. **Optional API POST** — sends a JSON snapshot to **`API_ENDPOINT_URL`** (your Django API, if you implement it).

So the “user information” here means **guest / reservation data visible to the hotel on Booking extranet** (name, relay email, phone, dates, price, room name on Booking, etc.) — **not** arbitrary Booking.com customers worldwide.

**Legal / ToS:** Automating extranet access may conflict with Booking.com’s terms. For production at scale, prefer **official Booking connectivity / API** programs. This integration guide assumes you have the right to use the data and comply with privacy laws (GDPR, etc.).

---

## 2. `booking.com_scraping` — module-by-module behavior

| Piece | Role |
|--------|------|
| **`main.py`** | Entire pipeline: IMAP, email parse, link filter, fetch, merge state, JSON/CSV, optional email alerts, optional HTTP POST. |
| **`generate_refresh_token.py`** | One-time Google OAuth refresh token for Gmail IMAP (XOAUTH2). |
| **`requirements.txt`** | `requests`, `beautifulsoup4`, `playwright`, `pywin32`, etc. |
| **`output/bookings_state.json`** | Canonical state keyed by Booking `res_id`. |
| **`output/booking_links.json` / `.csv`** | Flat list of active reservations for export. |
| **`output/processed_messages.json`** | Gmail message keys already handled. |
| **`output/last_saved_reservation_email.json`** | Watcher checkpoint for “only new emails”. |
| **`.booking_browser_profile/`** | Persistent Chromium profile for Playwright (login persists). |

**Fetch modes (`.env`):**

- **`BOOKING_FETCH_MODE=requests`** — HTTP only (fast, fails on heavy WAF / login).
- **`BOOKING_FETCH_MODE=browser`** — Playwright opens a real browser; you can complete login/2FA; cookies sync back to `requests` and optionally **`BOOKING_COOKIE_HEADER`** in `.env`.

**Data extraction (see `extract_booking_reservation_data` in `main.py`):**

- Parses **`window.__GOLEM__`** → `initialState`.
- Guest: `guestDetails`, contact heuristics, optional **`fetch_guest_phone_number`** POST to Booking’s internal JSON API.
- Outputs fields aligned with **`CSV_COLUMNS`**: `reservation_id`, `booking_number`, `guest_name`, `guest_email`, `guest_phone`, `checkin`, `checkout`, `room_name`, `total_price_formatted`, commission fields, `meal_plan`, etc.

---

## 3. `skyline_booking` — where that data would live

Your app is centered on **your** rooms and **your** reservations:

| Scraper field (examples) | Stayline concept | Notes |
|--------------------------|------------------|--------|
| `reservation_id` / `booking_number` | External OTA id | Stored as `Reservation.ota_source='booking.com'` + `Reservation.ota_reservation_id` (unique together). |
| `guest_name`, `guest_email`, `guest_phone` | Guest identity | Stored in **guest JSON** inside `Reservation.notes` (same mechanism as direct bookings): `guest_first_name`, `guest_last_name`, `guest_email`, `guest_phone`, plus `ota_*` metadata keys. |
| `checkin`, `checkout` | `Reservation.check_in`, `check_out` | Parse ISO dates (`YYYY-MM-DD`). |
| `total_price_amount` / currency | `Reservation.total_payment` | Map currency to your accounting rules; store one base currency or add currency field if needed. |
| `room_name` (long Booking string) | `Room` | Resolved via **`OtaRoomMapping`** (admin: substring → room), then **parentheses number extraction** → `Room.room_number`, then **`BOOKING_COM_FALLBACK_ROOM_NUMBER`** / first room. |
| `property_name` | `Building` / marketing | Can match `Building.building_name` or sit in notes. |
| `reservation_status`, `booking_event` | `Reservation.canceled`, `hold`, etc. | Map `cancelled` email → `canceled=True`; `ok` → active. |

**`Room` model** (`apps/rooms/models.py`): physical inventory (`room_number`, `building`, `websites_price_per_night`, …).  
**`Reservation` model** (`apps/bookings/models.py`): always tied to a **`room_id`**. You **cannot** insert a scraper row without deciding which **`Room`** it occupies.

---

## 4. Implemented integration (Stayline backend)

```
Gmail → booking.com_scraping/main.py → output/bookings_state.json
                    │
                    ├─ POST JSON ──► POST /api/integrations/booking-com/ingest/  (Bearer or X-Booking-Com-Ingest-Key)
                    │                      apps.bookings.ota_booking_com.ingest_payload
                    │
                    └─ (optional) Celery Beat ──► same ingest reading BOOKING_COM_STATE_JSON_PATH
```

**1. Migrate and configure `skyline_booking/.env`:**

```env
BOOKING_COM_INGEST_SECRET=generate-a-long-random-string
BOOKING_COM_FALLBACK_ROOM_NUMBER=101
BOOKING_COM_RECONCILE_ON_INGEST=1
# Optional file polling (requires Redis + celery worker + beat):
# BOOKING_COM_STATE_JSON_PATH=E:/path/to/booking.com_scraping/output/bookings_state.json
# BOOKING_COM_INGEST_INTERVAL_SECONDS=900
```

**2. Scraper `booking.com_scraping/.env` (same secret as `API_BEARER_TOKEN`):**

```env
API_ENDPOINT_URL=http://127.0.0.1:8000/api/integrations/booking-com/ingest/
API_BEARER_TOKEN=<same as BOOKING_COM_INGEST_SECRET>
```

**3. Automatic runs (no manual re-run of Django):**

- **Option A — Scraper pushes:** set `RUN_FOREVER=1` and `POLL_INTERVAL_SECONDS` in the scraper; each cycle ends with `send_bookings_to_api()` → your DB updates.
- **Option B — File polling:** put `BOOKING_COM_STATE_JSON_PATH` on the **same machine** as Celery (or a UNC path), run `celery -A config worker` and `celery -A config beat`; the beat entry `ingest-booking-com-json` calls `ingest_booking_com_from_file` on the interval.
- **Option C — Manual CLI:**  
  `python manage.py ingest_booking_com_json --path "E:/.../bookings_state.json"`
- **Option D — Lightweight watcher (no Celery required):**  
  `python manage.py run_booking_com_watcher --path "E:/.../bookings_state.json" --interval-seconds 20`

For Windows auto-start, create a scheduled task that runs the watcher at login:

```powershell
schtasks /Create /TN "Skyline BookingCom Watcher" /SC ONLOGON /RL HIGHEST /F `
  /TR "powershell -NoProfile -ExecutionPolicy Bypass -Command `"cd 'E:\Project''s\Sky-Line-Tours\Room-Booking\skyline_booking\backend'; .\.venv\Scripts\python.exe manage.py run_booking_com_watcher --interval-seconds 20`""
```

**4. Room mapping (admin → Ota room mappings):**  
Django admin → **Ota room mappings**: platform **Booking.com**, `match_substring` = text that appears in Booking’s `room_name` (e.g. `Single Room with Private Bathroom`), choose **Room**. Higher **priority** wins.

**5. API payload** (unchanged from scraper):

```json
{
  "generated_at": "2026-04-12T00:00:00+00:00",
  "source": "booking_scrap",
  "count": 1,
  "bookings": [ { ... } ]
}
```

**6. Reconcile:** if `BOOKING_COM_RECONCILE_ON_INGEST=1`, after upserting all rows in the payload, any existing `ota_source=booking.com` reservation whose `ota_reservation_id` is **not** in this snapshot is marked **canceled** (matches scraper behavior: cancelled bookings disappear from `bookings_state.json`).

**7. Payments / pictures / amenities / location:**  
The scraper does **not** download gallery images. **Pictures** and **amenities** come from your existing **`Room`** + **`RoomImage`** + **`RoomPlatform`** rows (seed with `seed_room_platform_demo` if needed). **Location** is your **`Building.address`** on the mapped room. **Payment** totals map to `Reservation.total_payment` / `actually_paid` (`actually_paid` = total when `is_paid_online` is true in the payload; else 0). Ledger `TransactionLog` rows are **not** auto-created in this pass — add later if you need accounting lines.

---

## 5. How to run the scraper (step-by-step)

**Prerequisites:** Windows as assumed by `win32crypt` / Chrome cookie paths; Python 3.10+.

1. `cd` to **`booking.com_scraping`**.
2. `python -m venv .venv` → activate → `pip install -r requirements.txt`.
3. `python -m playwright install chromium`.
4. Copy **`.env.example`** to **`.env`** (or create from README sections): set **Gmail OAuth**, **`EMAIL_USER`**, **`BOOKING_FETCH_MODE=browser`**, **`BOOKING_HEADLESS=0`** for first login.
5. Run **`python generate_refresh_token.py`** if you need a Gmail refresh token.
6. Run **`python main.py`** once.
7. Complete Booking login in the opened browser if prompted.
8. Check **`output/booking_links.json`** and **`output/bookings_state.json`**.

**24/7 mode:** `RUN_FOREVER=1` + `POLL_INTERVAL_SECONDS` (see scraper `README.md`).

---

## 6. How to run `skyline_booking` (reminder)

From **`skyline_booking/backend`**: venv, `pip install -r requirements.txt`, `../.env` with Postgres/Redis, `migrate`, `runserver`.  
Mobile: **`skyline_booking/mobile`**, `EXPO_PUBLIC_API_URL` pointing at your API.

---

## 7. Display on the “website” / app

| Surface | What to show |
|---------|----------------|
| **Staff / admin** | List reservations imported from Booking (`external_source`), guest contact, dates, mapping status if room ambiguous. |
| **Guest mobile app** | Only reservations where `user` matches; OTA imports may need **email match** or **booking reference code** flow to claim. |
| **Public marketing site** | Do **not** expose guest PII from scraper; only your own room catalog (`Room` + images). |

Wire **deep links** in staff UI: `top_link` / `reservation_page_url` → open Booking extranet for staff (internal tool).

---

## 7.1 CardLock / website_sync auto mode

Door-lock data appears only after `website_sync` posts events to:

- `POST /api/integrations/cardlock/events/`
- Header: `X-Cardlock-Ingest-Key: <CARDLOCK_INGEST_SECRET>`

Run `website_sync` as a background service (recommended via Task Scheduler or NSSM), not manually each time.  
If you are on Windows Task Scheduler:

```powershell
schtasks /Create /TN "Skyline CardLock Sync" /SC ONLOGON /RL HIGHEST /F `
  /TR "powershell -NoProfile -ExecutionPolicy Bypass -Command `"cd 'E:\path\to\website_sync'; .\.venv\Scripts\python.exe main.py`""
```

---

## 8. Checklist before going live

- [ ] Store **secrets** only in `.env` (never commit); lock down **`output/`** and **`.booking_browser_profile/`**.
- [ ] Add **database fields** for external OTA ids to avoid duplicate imports.
- [ ] Implement **room mapping**; do not guess wrong room for multi-room strings.
- [ ] Review **privacy policy** and retention for guest data from Booking.
- [ ] Prefer **official API** for long-term automation.

---

## 9. Quick reference — key files

| Project | File | Purpose |
|---------|------|---------|
| Scraper | `booking.com_scraping/main.py` | Full pipeline + `send_bookings_to_api` |
| Scraper | `booking.com_scraping/README.md` | Env vars, watcher, troubleshooting |
| Stayline | `backend/apps/bookings/models.py` | `Reservation`, `OtaRoomMapping`, `Platform` |
| Stayline | `backend/apps/bookings/ota_booking_com.py` | Ingest + room resolution |
| Stayline | `backend/apps/bookings/integrations_views.py` | `POST /api/integrations/booking-com/ingest/` |
| Stayline | `backend/apps/rooms/models.py` | `Room`, `RoomImage`, `Building` |
| Stayline | `docs/COMMIT_MANIFEST_2026-03-30.md` | Recent platform overview |

This document does **not** replace the scraper’s own **README.md**; use both together.
