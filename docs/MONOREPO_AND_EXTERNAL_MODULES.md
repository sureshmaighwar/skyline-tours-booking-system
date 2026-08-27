# Monorepo layout and external modules

This document describes how the **Stayline / Skyline Tours** codebase is organized on disk, which parts are tracked in **Git**, and how optional tools next to the main app relate to production.

---

## 1. Git repository root

The primary application Git repository is **`skyline_booking/`** (Django backend, Expo mobile app, shared TypeScript, and `docs/`).

Clone and run `git status`, `git commit`, and `git push` from **`skyline_booking/`** unless your team uses a different monorepo layout.

If your working copy also contains a parent folder **`Room-Booking/`** with this repository inside it, treat **`skyline_booking/`** as the Git root for version control.

**Tip (Windows paths with apostrophes):** use `node scripts/git-exec.mjs <git-args>` from `skyline_booking/` so Git runs without shell quoting issues. See [GIT_PUSH_GUIDE.md](GIT_PUSH_GUIDE.md).

---

## 2. Inside `skyline_booking/` (main product)

| Path | Role |
|------|------|
| **backend/** | Django 5 + DRF: REST API, Celery, Channels, admin integrations |
| **mobile/** | React Native (Expo) client: customer app + operational admin UI |
| **shared/** | Shared TypeScript (types, services, validators) consumed by mobile |
| **docs/** | Architecture, API reference, installation, operations, sync guides |
| **scripts/** | Helper scripts (auto-sync setup, Git helpers) |
| **docker-compose.yml** | Optional local stack (Postgres, Redis, backend, workers) |

### 2.1 Backend apps (`backend/apps/`)

| App | Responsibility |
|-----|------------------|
| **accounts** | Users, JWT auth, OAuth, email verification, password reset, throttling |
| **rooms** | Room types, amenities, catalog, availability |
| **bookings** | Reservations, holds, reviews; OTA ingest hooks (Booking.com) |
| **door_locks** | Locks, access logs, CardLock HTTP ingest, optional MDB polling |
| **payments** | Payments, gateway, webhooks, Celery follow-ups |
| **maintenance** | Maintenance schedules per room |
| **admin** | Staff dashboard APIs: stats, reports, system health, settings |
| **emails** | Template rendering, SendGrid/console backend, Celery email tasks, OAuth2 SMTP helpers |
| **contact** | Public contact form handling |
| **core** | Shared middleware, throttling, utilities |

Details: [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md), [backend/apps/README.md](../backend/apps/README.md), per-app `README.md` files.

### 2.2 Mobile (`mobile/`)

- **Expo Router** under `app/` (`(tabs)`, `(auth)`, `(admin)`, etc.).
- **Services** under `src/services/` (Axios API client, OAuth helpers).
- **i18n** under `src/i18n/locales/`.

Details: [MOBILE_ARCHITECTURE.md](MOBILE_ARCHITECTURE.md), [mobile/README.md](../mobile/README.md).

---

## 3. Sync agents (inside this repo)

These directories live **at the repository root** next to `backend/` and `mobile/`. They are **not** required to run the Django API or the Expo app locally, but they support **Booking.com** and **CardLock** automation and **Docker 24/7** runs (see [DOCKER_SYNC_AGENTS.md](DOCKER_SYNC_AGENTS.md), **`docker-compose.agents.yml`**).

### 3.1 `website_sync/` (CardLock → API agent)

- **Purpose:** Reads `CardLock.mdb` (via ODBC) and POSTs change events to Stayline’s HTTP ingest (`CARDLOCK_INGEST_SECRET`).
- **Entry:** `agent.py`, configuration via `config.json` (see `config.example.json`).
- **Documentation:** [../website_sync/README.md](../website_sync/README.md).

Related Stayline docs: [DOOR_LOCK_AUTO_SYNC.md](DOOR_LOCK_AUTO_SYNC.md), [AUTO_SYNC_QUICKSTART.md](AUTO_SYNC_QUICKSTART.md).

### 3.2 `booking.com_scraping/` (Booking extranet + Gmail)

- **Purpose:** Monitors Gmail for Booking.com messages, may drive Playwright against the extranet, maintains local JSON/CSV state, optionally POSTs snapshots to the backend ingest (`BOOKING_COM_INGEST_SECRET`).
- **Documentation:** [../booking.com_scraping/README.md](../booking.com_scraping/README.md).

Related Stayline docs: [BOOKING_COM_SCRAPER_INTEGRATION.md](BOOKING_COM_SCRAPER_INTEGRATION.md), [BOOKING_COM_AUTO_SYNC.md](BOOKING_COM_AUTO_SYNC.md), [AUTO_SYNC_QUICKSTART.md](AUTO_SYNC_QUICKSTART.md).

---

## 4. Data flow (integrations)

1. **Booking.com → Stayline:** File drop or HTTP ingest into `bookings` / OTA tables (Celery tasks, see `AUTO_SYNC_*` docs).
2. **CardLock → Stayline:** `website_sync` agent or direct MDB polling on Windows (`CARDLOCK_DATABASE_PATH`) populates door-lock and sync event data.

---

## 5. Documentation map

- **Single index:** [DOCUMENTATION_MAP.md](DOCUMENTATION_MAP.md)
- **Module overview (this repo):** [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md)
- **Full guide:** [COMPLETE_PROJECT_GUIDE.md](COMPLETE_PROJECT_GUIDE.md)

---

*Last updated: April 2026.*
