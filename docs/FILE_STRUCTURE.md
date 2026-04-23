# File structure — Stayline / Skyline Room Booking

Authoritative **directory map** and **HTTP mount points** for everything under **`skyline_booking/`** (monorepo app root). Last reviewed: **April 2026**.

For narrative architecture, see [ARCHITECTURE.md](ARCHITECTURE.md). For “what doc where”, see [DOCUMENTATION_MAP.md](DOCUMENTATION_MAP.md).

---

## 1. Top level (`skyline_booking/`)

```
skyline_booking/
├── README.md                    # Product overview, quick start, doc links
├── .env.example                 # Template: Django, Postgres, Redis, CORS, OAuth, ingest secrets
├── .env                         # Local secrets (gitignored)
├── .env.agents                  # Optional: Docker agent/sync overlay env
│
├── docker-compose.yml           # Default stack: db, redis, backend, celery (etc.)
├── docker-compose.dev.yml       # Dev overrides
├── docker-compose.prod.yml      # Production-oriented overrides
├── docker-compose.hub.yml       # Images from Docker Hub
├── docker-compose.sync.yml      # Optional: mount scraper JSON / sync paths
├── docker-compose.agents.yml    # Optional: scraper + website_sync agent containers
│
├── backend/                     # Django 5.x REST API
├── mobile/                      # React Native + Expo (Expo Router)
├── shared/                      # TypeScript shared package (types, services, …)
├── booking.com_scraping/        # Booking.com Gmail + extranet scraper (Python)
├── scripts/                     # deploy, migrate, auto-sync helpers (sh/bat/ps1)
└── docs/                        # Central documentation (this folder)
```

**Note:** Some docs refer to **`website_sync/`** as a sibling folder at the Git repo root (outside `skyline_booking/`). See [MONOREPO_AND_EXTERNAL_MODULES.md](MONOREPO_AND_EXTERNAL_MODULES.md).

---

## 2. Booking.com scraper (`booking.com_scraping/`)

Python tool: IMAP (Gmail XOAUTH2), optional Playwright extranet fetch, local JSON/CSV state, **HTTP POST** to Django `BookingComIngestView`.

```
booking.com_scraping/
├── README.md                    # Env vars, run modes, Docker, ingest wiring
├── main.py                      # Entry: email scan, extranet loop, API push, reports
├── generate_refresh_token.py    # One-time Google OAuth refresh token helper
├── requirements.txt             # Scraper venv (requests, playwright, …)
├── .env                         # Scraper-only env (gitignored)
├── .env.example                 # If present: template for scraper
├── output/                      # Generated artifacts (often gitignored)
│   ├── bookings_state.json      # Canonical keyed state (reservation_id → record)
│   ├── booking_links.json       # List export
│   ├── booking_links.csv
│   ├── scraped_reservations_report.json   # Formatted snapshot for humans / GET report API
│   ├── processed_message_keys.json
│   ├── sent_notification_keys.json
│   └── runner_status.json
└── .booking_browser_profile/    # Playwright persistent profile (optional; local only)
```

**Key env (see `booking.com_scraping/README.md`):** `BOOKING_FETCH_MODE`, `API_ENDPOINT_URL`, `API_BEARER_TOKEN`, `BOOKING_PUSH_EACH_RESERVATION`, `BOOKING_REQUEUE_FAILED_FETCHES`, `BOOKING_STANDALONE`, etc.

---

## 3. Backend (`backend/`)

```
backend/
├── manage.py
├── requirements.txt
├── Dockerfile
├── README.md                    # Commands, env, Celery, management commands
│
├── config/                      # Django project package
│   ├── settings.py              # DB, Redis, Celery, CORS, JWT, BOOKING_COM_*, etc.
│   ├── urls.py                  # Root URLconf (table below)
│   ├── asgi.py                  # ASGI + Channels
│   ├── wsgi.py
│   ├── celery.py
│   └── views.py                 # health, metrics
│
├── apps/
│   ├── README.md                # App matrix + API prefixes
│   ├── accounts/                # Users, JWT auth, OAuth hooks, tasks
│   ├── rooms/                   # RoomType, Room, amenities, availability
│   ├── bookings/                # Reservation (Booking) model, holds, reviews, OTA
│   │   ├── ota_booking_com.py   # Ingest payload, upsert, XLS import helpers
│   │   ├── integrations_views.py # BookingComIngestView, BookingComScraperReportView (wired in config.urls)
│   │   ├── booking_xls_import.py
│   │   ├── management/commands/ # import_booking_com_*, sync_booking_com, …
│   │   └── tasks.py             # Celery: emails, ingest_booking_com_from_file, …
│   ├── door_locks/              # Locks, CardLock HTTP/MDB, access logs
│   ├── payments/                # Transactions, gateway, webhooks
│   ├── maintenance/             # Maintenance schedules
│   ├── admin/                   # Staff dashboard API (stats, reservations CRUD, …)
│   ├── contact/                 # Public contact + FAQs
│   ├── emails/                  # Templates, SendGrid/SMTP, Celery delivery
│   └── core/                    # Middleware, throttling, shared utilities
│
├── docs/                        # Backend-specific guides (migrations, testing, …)
├── scripts/                     # DB verify, one-off utilities
├── templates/                   # Optional Django templates
├── static/ / media/             # Collected / uploaded files (runtime)
└── tests/ or per-app tests/     # pytest / API tests under apps/*/
```

---


## 4. Mobile (`mobile/`)

Expo Router app: guest **tabs**, **auth**, **rooms**, **booking** checkout, **account**, **admin** dashboard, **staff** tools.

```
mobile/
├── app/                         # Expo Router routes
│   ├── _layout.tsx
│   ├── index.tsx
│   ├── (auth)/                  # login, register, verify-email, passwords, terms
│   ├── (tabs)/                  # Guest: home, rooms, bookings, profile, contact, about
│   ├── (rooms)/                 # Room list + [id]
│   ├── (booking)/               # checkout, confirmation
│   ├── (account)/               # profile, bookings, wishlist, settings, …
│   ├── (admin)/                 # Staff: dashboard, reservations, customers, locks, …
│   ├── (staff)/                 # Housekeeping / maintenance style screens
│   └── dashboard.tsx            # Extra entry routes as needed
├── src/                         # components, services (api.ts), store, hooks, types
├── assets/
├── app.json, eas.json, package.json, tsconfig.json, babel.config.js, tailwind.config.js
├── README.md, QUICK_START.md, TROUBLESHOOTING.md
└── .env.example                 # EXPO_PUBLIC_API_URL, EXPO_PUBLIC_WS_URL, …
```

Path aliases typically include `@shared/*` → `../shared`. See [MOBILE_ARCHITECTURE.md](MOBILE_ARCHITECTURE.md).

---

## 5. Shared package (`shared/`)

```
shared/
├── types/
├── services/
├── hooks/
├── store/
├── utils/
├── validators/
├── constants/
├── package.json
├── tsconfig.json
└── README.md
```

Consumed by **mobile** (and any other TS frontends). See [CODE_SHARING_GUIDE.md](CODE_SHARING_GUIDE.md).

---

## 6. Scripts (`scripts/`)

```
scripts/
├── README.md                    # Auto-sync, Windows Task Scheduler
├── setup_auto_sync.sh / .bat
├── auto_sync.env.snippet
├── windows/
│   ├── run_booking_com_ingest.bat
│   ├── run_cardlock_mdb_sync.bat
│   └── create_scheduled_tasks.ps1
├── deploy.sh, migrate.sh, backup.sh, restore.sh, collectstatic.sh, restart.sh
├── start-windows-dev.bat
└── git-exec.mjs, release-git-commits.ps1
```

---

## 7. Docs (`docs/`)

High-signal entry points:

| Doc | Role |
|-----|------|
| [DOCUMENTATION_MAP.md](DOCUMENTATION_MAP.md) | Index of all documentation |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System design and data flow |
| [API_REFERENCE.md](API_REFERENCE.md) | REST surface (keep in sync with `urls.py`) |
| [BOOKING_COM_AUTO_SYNC.md](BOOKING_COM_AUTO_SYNC.md) | Celery + file ingest |
| [BOOKING_COM_SCRAPER_INTEGRATION.md](BOOKING_COM_SCRAPER_INTEGRATION.md) | Scraper → DB field mapping |
| [AUTO_SYNC_QUICKSTART.md](AUTO_SYNC_QUICKSTART.md) | End-to-end local / Docker sync |
| [DOCKER_SYNC_AGENTS.md](DOCKER_SYNC_AGENTS.md) | `docker-compose.agents.yml` runbook |

---

## 8. URL mount points (`backend/config/urls.py`)

| Path prefix | App / view | Purpose |
|-------------|------------|---------|
| `/admin/` | Django admin | Built-in admin site |
| `/api/health/` | `config.views.health` | Liveness |
| `/metrics/` | `config.views.metrics` | Metrics (ops) |
| `/api/integrations/booking-com/ingest/` | `BookingComIngestView` | Scraper POST (Bearer / shared secret) |
| `/api/integrations/booking-com/report/` | `BookingComScraperReportView` | GET formatted scraper JSON (auth same as ingest) |
| `/api/auth/` | `apps.accounts` | Register, JWT, refresh, me, verify, password reset |
| `/oauth/` | social_django | Social OAuth URLs |
| `/accounts/` | allauth | Account UI hooks |
| `/api/rooms/` | `apps.rooms` | Catalog, availability |
| `/api/reservations/` | `apps.bookings` | **Public + guest reservations** (name is `bookings` app) |
| `/api/locks/` | `apps.door_locks` | Lock control |
| `/api/transactions/` | `apps.payments` | Payments ledger |
| `/api/maintenance/` | `apps.maintenance` | Maintenance CRUD |
| `/api/admin/` | `apps.admin` | **Staff dashboard** REST API |
| `/api/integrations/cardlock/` | `apps.door_locks.integrations` | CardLock ingest |
| `/api/contact/` | `apps.contact` | Contact form |
| `/api/faqs/` | `apps.contact` | FAQs |

**Naming note:** The **guest/admin “bookings” UI** often calls **`/api/reservations/`** (Django `Reservation` model / `Booking` proxy). The older doc line `/api/bookings/` is **incorrect** for this codebase.

WebSocket routes (if enabled) are documented in [backend/docs/WEBSOCKET_API.md](../backend/docs/WEBSOCKET_API.md).

---

## 9. Related environment variables (cross-cutting)

| Area | Django (`skyline_booking/.env`) | Scraper (`booking.com_scraping/.env`) |
|------|--------------------------------|----------------------------------------|
| Booking.com HTTP ingest | `BOOKING_COM_INGEST_SECRET`, `BOOKING_COM_FALLBACK_ROOM_NUMBER`, `BOOKING_COM_SCRAPER_REPORT_PATH` | `API_ENDPOINT_URL`, `API_BEARER_TOKEN` (must match secret) |
| Booking.com file ingest | `BOOKING_COM_STATE_JSON_PATH`, Celery beat | Scraper writes `output/bookings_state.json` |
| CORS / hosts | `CORS_ALLOWED_ORIGINS`, `ALLOWED_HOSTS` | — |

---

## 10. Maintenance

When you add a new **top-level folder**, **Docker compose file**, or **API prefix**, update:

1. This file (`docs/FILE_STRUCTURE.md`)
2. [DOCUMENTATION_MAP.md](DOCUMENTATION_MAP.md) if a new doc is added
3. [API_REFERENCE.md](API_REFERENCE.md) for new routes
4. Root [README.md](../README.md) “Project structure” box if user-facing
