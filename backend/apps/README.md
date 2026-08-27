# Backend apps — Overview

All Django applications live under `backend/apps/`. Each app has its own **README.md** in its folder with models, API, and key files.

| App | Purpose | API prefix |
|-----|---------|------------|
| [accounts](accounts/README.md) | Auth & users (register, login, JWT, verify-email, password-reset) | `/api/auth/` |
| [rooms](rooms/README.md) | Room types, amenities, room catalog, availability | `/api/rooms/` |
| [bookings](bookings/README.md) | Reservations, holds, reviews; Celery emails; **Booking.com OTA** ingest (file + HTTP) | `/api/reservations/` (URLconf); ingest/report under `/api/integrations/booking-com/` |
| [door_locks](door_locks/README.md) | Smart lock control, cards, access logs; **CardLock** HTTP/MDB ingest | `/api/locks/`, `/api/integrations/cardlock/` |
| [payments](payments/README.md) | Payments, gateway, refunds, webhook; Celery timeout & reminders | `/api/transactions/` |
| [maintenance](maintenance/README.md) | Room maintenance schedules | `/api/maintenance/` |
| **admin** | Staff dashboard APIs (stats, bookings/rooms/customers, reports, system health, cache-backed settings) | `/api/admin/` |
| **emails** | Email templates, delivery (SendGrid/console), Celery tasks, optional SMTP OAuth2 | (internal; invoked by accounts, bookings, etc.) |
| **contact** | Public contact form | `/api/contact/` (see root URLconf) |
| **core** | Shared middleware, throttling, utilities | (used across views) |

**Dependencies:** bookings → rooms, accounts; payments → bookings; door_locks → rooms, accounts; maintenance → rooms, accounts.

**Monorepo note:** optional folders **`website_sync/`** and **`booking.com_scraping/`** may live next to `skyline_booking/` on disk; see [docs/MONOREPO_AND_EXTERNAL_MODULES.md](../../docs/MONOREPO_AND_EXTERNAL_MODULES.md).

Full API list: [docs/API_REFERENCE.md](../../docs/API_REFERENCE.md). Architecture: [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).
