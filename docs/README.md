# Skyline Tours — Documentation Index

This folder contains technical documentation for the **Skyline Tours Room Booking System**.

---

## Central docs (this folder)

| Document | Description |
|----------|-------------|
| [DOCUMENTATION_MAP.md](DOCUMENTATION_MAP.md) | **Start here** — where to find each doc (single reference) |
| [MONOREPO_AND_EXTERNAL_MODULES.md](MONOREPO_AND_EXTERNAL_MODULES.md) | Git root, sibling `website_sync` / `booking.com_scraping`, backend apps, integration flow |
| [WORKTREE_CHANGE_INVENTORY_2026-04-14.md](WORKTREE_CHANGE_INVENTORY_2026-04-14.md) | Reference categories for pending changes (commit planning) |
| [CHANGELOG_2026-03.md](CHANGELOG_2026-03.md) | March 2026 updates: OAuth, CORS, migrations, demo seed |
| [COMMIT_MANIFEST_2026-04-14.md](COMMIT_MANIFEST_2026-04-14.md) | April 2026: GitHub push checklist, **file-by-file commit body** (`COMMIT_BODY_OTA_2026.txt`), Option B multi-commit |
| [COMMIT_MANIFEST_2026-03-30.md](COMMIT_MANIFEST_2026-03-30.md) | Area-by-area map of what changed (backend, mobile, docs) |
| [GIT_PUSH_GUIDE.md](GIT_PUSH_GUIDE.md) | Branch strategy, meaningful commits, remote URL, `push_to_github.bat` |
| [REDIS_SETUP_WINDOWS.md](REDIS_SETUP_WINDOWS.md) | Redis on Windows for Celery/Channels/cache |
| [BOOKING_COM_AUTO_SYNC.md](BOOKING_COM_AUTO_SYNC.md) | Booking.com Celery/file ingest and HTTP API |
| [BOOKING_COM_XLS_IMPORT.md](BOOKING_COM_XLS_IMPORT.md) | Import historical `.xls` / `.xlsx` Booking.com exports into `reservations` |
| [BOOKING_COM_SCRAPER_INTEGRATION.md](BOOKING_COM_SCRAPER_INTEGRATION.md) | Extranet scraper (`booking.com_scraping`) → database & UI mapping |
| [DOOR_LOCK_AUTO_SYNC.md](DOOR_LOCK_AUTO_SYNC.md) | CardLock HTTP ingest, optional MDB poll, Celery heartbeat |
| [AUTO_SYNC_QUICKSTART.md](AUTO_SYNC_QUICKSTART.md) | Copy-paste auto-sync setup: Booking.com JSON + CardLock (Celery or Task Scheduler) |
| [AUTO_SYNC_MONITORING.md](AUTO_SYNC_MONITORING.md) | Logs, Celery task results, DB checks, troubleshooting |
| [COMPLETE_PROJECT_GUIDE.md](COMPLETE_PROJECT_GUIDE.md) | **Full project guide** — APIs, auth, security, DB, mobile, design, shared (module-by-module) |
| [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) | Module-by-module analysis: backend config & apps, mobile, shared |
| [FILE_STRUCTURE.md](FILE_STRUCTURE.md) | **Canonical** file tree + URL mount points (includes `booking.com_scraping`, admin/contact/emails apps) |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System architecture, data flow, tech stack |
| [API_REFERENCE.md](API_REFERENCE.md) | REST API endpoints reference |
| [ADMIN_GUIDE.md](ADMIN_GUIDE.md) | Admin dashboard: stats, bookings, rooms, system health, settings |
| [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md) | Step-by-step installation (backend + mobile, Docker, troubleshooting) |
| [DATABASE_SETUP.md](DATABASE_SETUP.md) | Database creation and Django migrations |
| [MOBILE_ARCHITECTURE.md](MOBILE_ARCHITECTURE.md) | Mobile app: navigation, state, API, offline, security |
| [MISFUNCTIONS_AND_REMEDIATION.md](MISFUNCTIONS_AND_REMEDIATION.md) | Known misfunctions: symptoms, root causes, application vs infrastructure remediation |
| [SECURITY_ROTATION_RUNBOOK.md](SECURITY_ROTATION_RUNBOOK.md) | Credential rotation: categories, providers, VPS steps, verification (no secret values) |
| [SECURITY_ROTATION_GUIDE.md](SECURITY_ROTATION_GUIDE.md) | Entry point → runbook |
| [CHANGELOG_FIX.md](CHANGELOG_FIX.md) | Security and configuration fix changelog |
| [MOBILE_MIGRATION_GUIDE.md](MOBILE_MIGRATION_GUIDE.md) | Why React Native, what changed, what stayed same |
| [CODE_SHARING_GUIDE.md](CODE_SHARING_GUIDE.md) | Shared vs platform-specific code; imports; testing |
| [editor/README.md](editor/README.md) | Editor/Cursor-related exports (optional) |
| [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) | Deployment: Docker, Nginx, SSL, scripts, CI/CD |
| [BACKEND_AND_FRONTEND_LIVE_DEPLOY.md](BACKEND_AND_FRONTEND_LIVE_DEPLOY.md) | **Live deploy:** backend + Expo web — env, files, Hub vs Git, commands, DNS/HTTPS |
| [BACKUP_RESTORE.md](BACKUP_RESTORE.md) | Backup and restore procedures |
| [MONITORING.md](MONITORING.md) | Health, metrics, Sentry, logging |
| [DOCKER_HUB_DEPLOY.md](DOCKER_HUB_DEPLOY.md) | Docker Hub: build, push, deploy with compose hub file |
| [DOCKER_HUB_BUILD_PUSH.md](DOCKER_HUB_BUILD_PUSH.md) | Build & push images (English) |
| [OPERATIONS_AND_CI_CD.md](OPERATIONS_AND_CI_CD.md) | **Operations & CI/CD** — DB, Redis, Celery, Docker, GitHub workflows, secrets |

---

## Project root

- [README.md](../README.md) — Project overview and quick start

---

## Backend

- [backend/README.md](../backend/README.md) — Django apps, commands, environment
- [backend/apps/README.md](../backend/apps/README.md) — All apps overview
- **backend/docs/** — [API_TESTING_THUNDER_CLIENT.md](../backend/docs/API_TESTING_THUNDER_CLIENT.md), [REDIS_SETUP_GUIDE.md](../backend/docs/REDIS_SETUP_GUIDE.md), [STAFF_ACCOUNTS_GUIDE.md](../backend/docs/STAFF_ACCOUNTS_GUIDE.md), [TESTING.md](../backend/docs/TESTING.md), [SECURITY_CHECKLIST.md](../backend/docs/SECURITY_CHECKLIST.md), [EMAIL_NOTIFICATIONS.md](../backend/docs/EMAIL_NOTIFICATIONS.md), [WEBSOCKET_API.md](../backend/docs/WEBSOCKET_API.md)
- Each app: `backend/apps/<app>/README.md`

---

## Mobile & shared

- [mobile/README.md](../mobile/README.md) — React Native + Expo setup, EAS build, troubleshooting
- [mobile/QUICK_START.md](../mobile/QUICK_START.md) — 5-minute mobile setup
- [mobile/TROUBLESHOOTING.md](../mobile/TROUBLESHOOTING.md) — Expo web, shared package, cache
- [shared/README.md](../shared/README.md) — Shared types, services, store, validators
