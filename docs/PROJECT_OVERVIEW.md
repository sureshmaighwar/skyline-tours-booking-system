# Project Overview — Skyline Tours Room Booking

Module-by-module analysis of the **Skyline Tours Room Booking System**. All paths are relative to **`skyline_booking/`** (project root).

For an up-to-date **directory tree and URL table**, see **[FILE_STRUCTURE.md](FILE_STRUCTURE.md)** (canonical as of April 2026).

---

## 1. High-level structure

| Folder / area | Purpose |
|---------------|---------|
| **backend/** | Django 5.x REST API: auth, rooms, reservations, door locks, payments, maintenance, staff admin API, contact, emails |
| **mobile/** | React Native (Expo) app — primary client; uses shared package |
| **shared/** | Shared TypeScript: types, services, store, utils, validators, constants (used by mobile) |
| **booking.com_scraping/** | Python scraper: Gmail + Booking extranet → JSON state + HTTP POST to `/api/integrations/booking-com/ingest/` |
| **scripts/** | Shell/BAT/PowerShell helpers: deploy, migrate, auto-sync, Windows Task Scheduler |
| **docs/** | Central documentation (this file, architecture, API reference, installation, etc.) |
| **.env / .env.example** | Environment variables (project root); backend loads from here |
| **docker-compose*.yml** | Default stack plus optional overlays (sync, agents, hub, prod) |

There is **no separate `frontend/`** folder; the main client is the **mobile** app (Expo web builds share the same codebase).

---

## 2. Backend (`backend/`)

### 2.1 Config (`backend/config/`)

| File | Purpose |
|------|---------|
| **settings.py** | Django settings: DB (PostgreSQL), cache (Redis or LocMem if `USE_LOCAL_CACHE=1`), Celery, Channels, CORS, JWT, INSTALLED_APPS, REST_FRAMEWORK, AUTH_USER_MODEL |
| **settings_test.py** | Test overrides (e.g. SQLite, cache, throttle, payment webhook) |
| **urls.py** | Root URLconf: `/admin/`, `/api/health/`, `/api/integrations/booking-com/*`, `/api/auth/`, `/api/rooms/`, `/api/reservations/`, `/api/locks/`, `/api/transactions/`, `/api/maintenance/`, `/api/admin/`, `/api/contact/`, `/api/faqs/`, OAuth/allauth routes |
| **wsgi.py** | WSGI entry for Django |
| **asgi.py** | ASGI entry for Django Channels (WebSockets) |
| **celery.py** | Celery app, autodiscover tasks |
| **routing.py** | WebSocket URL routing |
| **middleware.py** | JWT user injection, rate limit, role context |
| **logging_middleware.py** | Request logging, failed-login logging |
| **request_id_middleware.py** | X-Request-ID |
| **security_middleware.py** | Security headers |
| **websocket_middleware.py** | WebSocket JWT auth, rate limit, inactivity timeout |

### 2.2 Apps (`backend/apps/`)

| App | Models (main) | Responsibility | API prefix |
|-----|----------------|----------------|------------|
| **accounts** | User, EmailVerificationToken, PasswordResetToken, AuthProvider | Registration, login (JWT), logout, me, change-password, verify-email, forgot-password, reset-password, OAuth (Google/Facebook); throttling; lockout | `/api/auth/` |
| **rooms** | RoomType, Amenity, Room, RoomStatus | Room catalog, types, amenities, availability check, featured; filters (price, type, availability) | `/api/rooms/` |
| **bookings** | Booking, BookingHold, Review, PaymentStatus, BookingStatus | Reservations, holds, reviews; Celery: release holds, confirmation/reminder emails; signals for WebSocket | `/api/reservations/`; Booking.com scraper: `/api/integrations/booking-com/ingest/`, `.../report/` |
| **door_locks** | DoorLock, AccessLog, etc. | Unlock/lock/status by lock id, card register/remove, access logs, generate temp code; LockService (MQTT/HTTP); encryption | `/api/locks/`; CardLock ingest: `/api/integrations/cardlock/events/` |
| **payments** | Payment, PaymentStatus | Ledger + gateway payments, verify/refund, webhook; transaction logs/types/sources; Celery: timeout, reminders | `/api/transactions/` |
| **maintenance** | MaintenanceSchedule | CRUD maintenance schedules (cleaning, repair, inspection, deep_clean) | `/api/maintenance/` |
| **admin** | — (uses other apps) | Dashboard: stats, bookings trend, revenue, occupancy; admin bookings/rooms/customers/reports/settings; staff-only | `/api/admin/` |
| **emails** | — | Email services (templates, SendGrid/console); Celery tasks: welcome, booking confirmation, payment receipt, reminder, checkout thankyou | (called by other apps) |
| **core** | — | Shared utilities; throttling classes (PublicRateThrottle, etc.) | (used by views) |

Each app typically has: `models.py`, `views.py` (or viewsets), `urls.py`, `serializers.py`, `admin.py`, `migrations/`, and app-specific modules (e.g. `tasks.py`, `lock_service.py`, `payment_service.py`, `permissions.py`).

### 2.3 Backend docs (`backend/docs/`)

| Document | Purpose |
|----------|---------|
| **API_TESTING_THUNDER_CLIENT.md** | How to run backend and test all APIs with Thunder Client (full URLs, body, headers) |
| **REDIS_SETUP_GUIDE.md** | Redis setup on Windows (Docker, WSL, Memurai); `USE_LOCAL_CACHE` |
| **STAFF_ACCOUNTS_GUIDE.md** | Creating Super Admin and Staff users (CLI and Django admin) |
| **TESTING.md** | Backend testing (pytest, coverage) |
| **SECURITY_CHECKLIST.md** | Pre-production security checklist |
| **EMAIL_NOTIFICATIONS.md** | Email notification system |
| **WEBSOCKET_API.md** | WebSocket endpoints and auth |

---

## 3. Mobile (`mobile/`)

| Area | Purpose |
|------|---------|
| **app/** | Expo Router: `_layout.tsx`, `index.tsx`, `(auth)/`, `(tabs)/`, `(rooms)/`, `(booking)/`, `(account)/` |
| **src/components/** | Reusable UI components |
| **src/navigation/** | Navigation helpers |
| **src/services/** | API client (e.g. `api.ts`, base URL) |
| **src/store/** | Zustand state |
| **src/types/** | Local types |
| **src/utils/** | Helpers |
| **assets/** | Images, fonts |
| **app.json** | Expo config (scheme, plugins, bundle IDs) |
| **eas.json** | EAS Build profiles |
| **package.json**, **tsconfig.json**, **babel.config.js**, **tailwind.config.js**, **metro.config.js** | Build and path aliases (`@/*`, `@shared/*`) |

See [MOBILE_ARCHITECTURE.md](MOBILE_ARCHITECTURE.md) and [../mobile/README.md](../mobile/README.md).

---

## 4. Shared (`shared/`)

Reusable TypeScript used by **mobile** (and future web if added): **types/**, **services/**, **store/**, **utils/**, **validators/**, **constants/** — no DOM; platform-agnostic. Consumed via `@shared/*` from mobile. See [CODE_SHARING_GUIDE.md](CODE_SHARING_GUIDE.md) and [../shared/README.md](../shared/README.md).

---

## 5. Central docs (`docs/`)

| Document | Purpose |
|----------|---------|
| **README.md** | Documentation index (this folder + backend/mobile/shared) |
| **DOCUMENTATION_MAP.md** | Single reference: where each doc lives |
| **PROJECT_OVERVIEW.md** | This file — module-by-module analysis |
| **FILE_STRUCTURE.md** | Full file tree and URL mount points |
| **ARCHITECTURE.md** | System design, data flow, tech stack |
| **API_REFERENCE.md** | REST API endpoints |
| **MOBILE_ARCHITECTURE.md** | Mobile app architecture |
| **CODE_SHARING_GUIDE.md** | Shared vs platform-specific code |
| **INSTALLATION_GUIDE.md** | Step-by-step installation |
| **DATABASE_SETUP.md** | Database and Django migrations |

**backend/docs/** and **docs/editor/** (if present) hold backend-specific and editor/Cursor-related docs.

---

## 6. Data flow (summary)

1. **Auth:** User registers/logs in via `/api/auth/` → JWT issued → mobile stores tokens → `Authorization: Bearer <access>` on requests.
2. **Rooms:** List/filter rooms, availability check → `/api/rooms/`.
3. **Reservations:** Create hold (optional) → create reservation → `/api/reservations/` (and optional `POST /api/reservations/create/`); confirmation email via Celery.
4. **Payments:** Record ledger payment or initiate gateway payment under `/api/transactions/` → webhook updates `Payment` / reservation → `POST /api/transactions/webhook/`.
5. **Locks:** Unlock/lock/status by **lock** id (user must be allowed for that lock) → `/api/locks/<pk>/`.
6. **Admin:** Staff/superuser → dashboard, bookings, rooms, customers, reports → `/api/admin/`.

---

## 7. Tech stack summary

- **Backend:** Django 5.x, DRF, Simple JWT, PostgreSQL, Redis (or LocMem), Celery, Channels, CORS, python-dotenv.
- **Mobile:** React Native, Expo, Expo Router, TypeScript, Zustand, Axios, Zod, NativeWind, React Native Paper, Expo Secure Store.
- **Shared:** TypeScript types, services, store, utils, validators, constants.

---

## 8. External and sibling tools (optional)

Some deployments keep **CardLock** and **Booking.com** helpers **next to** `skyline_booking/` on disk (not necessarily in the same Git remote):

| Folder | Role |
|--------|------|
| **website_sync/** | Python agent: read `CardLock.mdb`, POST events to Stayline CardLock ingest |
| **booking.com_scraping/** | Gmail + extranet workflow; optional POST to Booking ingest |

Authoritative overview: [MONOREPO_AND_EXTERNAL_MODULES.md](MONOREPO_AND_EXTERNAL_MODULES.md). Stayline integration: [AUTO_SYNC_QUICKSTART.md](AUTO_SYNC_QUICKSTART.md), [BOOKING_COM_SCRAPER_INTEGRATION.md](BOOKING_COM_SCRAPER_INTEGRATION.md), [DOOR_LOCK_AUTO_SYNC.md](DOOR_LOCK_AUTO_SYNC.md).

---

*For file tree and URLs see [FILE_STRUCTURE.md](FILE_STRUCTURE.md). For API details see [API_REFERENCE.md](API_REFERENCE.md) and [backend/docs/API_TESTING_THUNDER_CLIENT.md](../backend/docs/API_TESTING_THUNDER_CLIENT.md).*
