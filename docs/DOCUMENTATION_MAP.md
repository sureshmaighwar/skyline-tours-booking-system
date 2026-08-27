# Documentation Map — Skyline Tours Room Booking

Single reference for **where each piece of documentation lives**. All paths are relative to **`skyline_booking/`** (project root).

---

## 1. Project root (`skyline_booking/`)

| File | Purpose |
|------|---------|
| **README.md** | Project overview, version, stack, quick start (backend + mobile), OAuth/CORS/demo seed, tech summary, env, links to docs |
| **.env.example** | Template for `.env` (Django, Postgres, Redis, Celery, CORS/CSRF for Expo web, OAuth, email, optional locks/payments) |
| **docs/CHANGELOG_2026-03.md** | March 2026 release highlights, upgrade steps, links to migration and Redis docs |
| **docs/COMMIT_MANIFEST_2026-04-14.md** | GitHub push: per-area commit body, `git commit -F docs/COMMIT_BODY_OTA_2026.txt`, `push_to_github.bat`, path-with-apostrophe note |
| **docs/MONOREPO_AND_EXTERNAL_MODULES.md** | **Monorepo layout:** Git root, `skyline_booking` vs sibling `website_sync` / `booking.com_scraping`, backend app list, integration flow |
| **docs/WORKTREE_CHANGE_INVENTORY_2026-04-14.md** | Reference categories for uncommitted changes (plan commits); use with `git status` |
| **docs/COMMIT_MANIFEST_2026-03-30.md** | Area-by-area explanation of backend, mobile, and docs (companion to Git history) |
| **docs/BOOKING_COM_SCRAPER_INTEGRATION.md** | How `booking.com_scraping` works and how to map guest/reservation data into Stayline DB and UI |
| **docs/AUTO_SYNC_QUICKSTART.md** | Copy-paste auto-sync: env, scripts, Celery or Windows Task Scheduler, Docker overlay |
| **docs/AUTO_SYNC_MONITORING.md** | Celery logs, task results, system health, DB checks, troubleshooting |
| **scripts/README.md** | Auto-sync helper scripts under `skyline_booking/scripts/` |
| **booking.com_scraping/README.md** | **Booking.com scraper** (Python): Gmail XOAUTH2, Playwright extranet, `output/` state, HTTP ingest to Django; env reference |

---

## 2. Central docs (`docs/`)

| File | Purpose |
|------|---------|
| **docs/README.md** | Index of all documentation (this folder, backend, mobile, shared); includes auto-sync quick start & monitoring |
| **docs/DOCUMENTATION_MAP.md** | This file — where to find each doc |
| **docs/PROJECT_OVERVIEW.md** | Module-by-module analysis: backend config & apps, mobile, shared, data flow, external tools |
| **docs/FILE_STRUCTURE.md** | **Canonical** repo tree (`booking.com_scraping`, all Django apps, mobile routes), **correct** `/api/reservations/` + integrations URLs, Docker/scripts |
| **docs/ARCHITECTURE.md** | System design, backend apps, data flow, tech stack |
| **docs/API_REFERENCE.md** | REST API endpoints (auth, rooms, bookings, locks, payments, maintenance, admin) |
| **docs/INSTALLATION_GUIDE.md** | Step-by-step installation (Python, Postgres, Redis, Node, venv, migrate, .env, servers, Celery, Docker) |
| **docs/DATABASE_SETUP.md** | Database creation, credentials, Django migrations, table list |
| **docs/MOBILE_ARCHITECTURE.md** | Mobile app: navigation, state, API, offline strategy, security |
| **docs/MULTILINGUAL_SETUP.md** | Expo i18n: 12 LTR locales, `npm run i18n:fill-locales`, keys, testing, translator notes |
| **docs/AUTO_LANGUAGE_DETECTION.md** | Cold-start locale: browser/device detection, AsyncStorage prefs, manual override, 7-day auto cache, testing |
| **docs/POLICIES_TERMS_IMPLEMENTATION.md** | Legal hub routes (`/(tabs)/policies/*`), `policyEnBundle.ts`, footer/settings/checkout links, legal review checklist |
| **docs/MOBILE_MIGRATION_GUIDE.md** | Why React Native, what changed, what stayed same |
| **docs/CODE_SHARING_GUIDE.md** | What lives in shared vs platform-specific; imports; testing |
| **docs/editor/README.md** | Editor/Cursor-related exports (project structure, prompts); optional |
| **docs/GIT_PUSH_GUIDE.md** | Push to GitHub: branch strategy (main, backend, frontend, shared, docs), meaningful commits, script |
| **docs/DEPLOYMENT_GUIDE.md** | Step-by-step deployment (Docker, Nginx, SSL, scripts, CI/CD, VPS Expo Web same-domain, section 13 git pull on live VPS) |
| **docs/BACKEND_AND_FRONTEND_LIVE_DEPLOY.md** | **Backend + Expo web live deploy** — env vars, which files matter, Hub vs Git deploy, build-args, commands, DNS/HTTPS, CI gaps |
| **docs/OPERATIONS_AND_CI_CD.md** | **Infrastructure & CI/CD** — PostgreSQL, Redis, Celery, Docker Hub, GitHub Actions, deploy secrets, troubleshooting (English) |
| **docs/BACKUP_RESTORE.md** | Database and media backup/restore, S3, retention |
| **docs/MONITORING.md** | Health, metrics, Sentry, logging, alerts |
| **docs/DOCKER_HUB_DEPLOY.md** | Build and push images (sainsuresh/*) to Docker Hub; deploy with one command |
| **docs/DOCKER_HUB_BUILD_PUSH.md** | Build and push backend + DB images to Docker Hub (English, step-by-step + script) |
| **docs/DOCKER_HUB_TEST.md** | Hub images ko test/verify: web container, health, migrate, logs |
| **docs/DOCKER_SYNC_AGENTS.md** | Docker images for `booking.com_scraping` + `website_sync`, Compose, GitHub → Docker Hub, API wiring |
| **docs/ANALYSIS_AND_VALIDATION_GUIDE.md** | Full project analysis (backend, mobile, Docker, env) + step-by-step local validation guide |
| **docs/MISFUNCTIONS_AND_REMEDIATION.md** | **Known misfunctions** (web deploy, navigation #185, Reanimated web, logout 400, images, Redis/Celery) — symptoms, causes, code vs ops fixes |
| **docs/SECURITY_ROTATION_RUNBOOK.md** | **Credential rotation runbook** — secret categories (no values), Google/Booking/Postgres/SendGrid/JWT/CardLock, VPS `.env`, verification |
| **docs/SECURITY_ROTATION_GUIDE.md** | Short pointer → `SECURITY_ROTATION_RUNBOOK.md` |
| **docs/CHANGELOG_FIX.md** | Security / config fix log (complement to main changelog) |
| **DOCS/SECURITY_ROTATION_RUNBOOK.md** | Pointer to `docs/SECURITY_ROTATION_RUNBOOK.md` |
| **DOCS/SECURITY_ROTATION_GUIDE.md** | Pointer to `docs/SECURITY_ROTATION_GUIDE.md` |
| **docs/COMPLETE_PROJECT_GUIDE.md** | **Single comprehensive guide** — backend apps, APIs, auth, security, DB, mobile, design, shared, env (module-by-module) |
| **docs/REDIS_SETUP_WINDOWS.md** | Redis on Windows: Docker, WSL, Memurai; ties to `REDIS_URL` and `docs/INSTALLATION_GUIDE.md` |
| **backend/docs/MIGRATION_GUIDE.md** | Database migration strategy and schema alignment notes |
| **docs/ADMIN_GUIDE.md** | Admin dashboard: stats, bookings, rooms, customers, employees, reports, system health, settings |

---

## 3. Backend

| File | Purpose |
|------|---------|
| **backend/README.md** | Django apps list, commands (migrate, runserver, celery, `seed_room_platform_demo`, create_staff_user), OAuth env keys, URL layout |
| **backend/apps/README.md** | Overview of all apps with links to each app’s README |
| **backend/apps/accounts/README.md** | User model, auth API, serializers, backends, utils |
| **backend/apps/rooms/README.md** | RoomType, Amenity, Room, availability, filters, API |
| **backend/apps/bookings/README.md** | Booking, BookingHold, Review, Celery tasks, API |
| **backend/apps/door_locks/README.md** | DoorLock, AccessLog, LockService, encryption, API |
| **backend/apps/payments/README.md** | Payment model, PaymentService, Celery tasks, API, webhook |
| **backend/apps/maintenance/README.md** | MaintenanceSchedule model, API |
| **backend/docs/API_TESTING_THUNDER_CLIENT.md** | How to run backend and test all APIs with Thunder Client (full URLs, body, headers) |
| **backend/docs/REDIS_SETUP_GUIDE.md** | Redis setup on Windows (Docker, WSL, Memurai); USE_LOCAL_CACHE |
| **backend/docs/STAFF_ACCOUNTS_GUIDE.md** | Creating Super Admin and Staff users (CLI and Django admin) |
| **backend/docs/TESTING.md** | Backend testing (pytest, coverage) |
| **backend/docs/SECURITY_CHECKLIST.md** | Pre-production security checklist |
| **backend/docs/EMAIL_NOTIFICATIONS.md** | Email notification system |
| **backend/docs/WEBSOCKET_API.md** | WebSocket endpoints and auth |

---

## 4. Mobile

| File | Purpose |
|------|---------|
| **mobile/README.md** | React Native + Expo setup, EAS build, simulator/emulator, path aliases, CORS/API URL notes, troubleshooting |
| **mobile/QUICK_START.md** | 5-minute mobile setup |
| **mobile/TROUBLESHOOTING.md** | Expo / web / monorepo issues and fixes |

---

## 5. Shared

| File | Purpose |
|------|---------|
| **shared/README.md** | Shared package: types, services, store, utils, validators; how to import; examples |

---

## 6. Optional: editor docs

If you have a **Room-Booking/Docs** folder (Cursor exports, prompts), move its contents into **skyline_booking/docs/editor/** so all docs live under the project. See **docs/editor/README.md**.

---

## 7. Quick lookup

| Need | Document |
|------|----------|
| **Full project guide (APIs, auth, DB, mobile, design)** | [COMPLETE_PROJECT_GUIDE.md](COMPLETE_PROJECT_GUIDE.md) |
| **Monorepo + CardLock / Booking tools** | [MONOREPO_AND_EXTERNAL_MODULES.md](MONOREPO_AND_EXTERNAL_MODULES.md) |
| **Docker, Redis, Celery, GitHub Actions** | [OPERATIONS_AND_CI_CD.md](OPERATIONS_AND_CI_CD.md) |
| **What changed (area-by-area, Mar 2026)** | [COMMIT_MANIFEST_2026-03-30.md](COMMIT_MANIFEST_2026-03-30.md) · [CHANGELOG_2026-03.md](CHANGELOG_2026-03.md) |
| **Push this repo to GitHub** | [GIT_PUSH_GUIDE.md](GIT_PUSH_GUIDE.md) (includes March 2026 release commands) |
| Run the project | [README.md](../README.md) (Quick start) or [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md) |
| Full analysis + validate locally | [ANALYSIS_AND_VALIDATION_GUIDE.md](ANALYSIS_AND_VALIDATION_GUIDE.md) |
| API endpoints | [API_REFERENCE.md](API_REFERENCE.md) · [backend/docs/API_TESTING_THUNDER_CLIENT.md](../backend/docs/API_TESTING_THUNDER_CLIENT.md) |
| Admin dashboard & APIs | [ADMIN_GUIDE.md](ADMIN_GUIDE.md) |
| Backend organization | [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [backend/README.md](../backend/README.md) |
| File/folder layout (canonical tree) | [FILE_STRUCTURE.md](FILE_STRUCTURE.md) |
| Booking.com scraper (runbook) | [booking.com_scraping/README.md](../booking.com_scraping/README.md) |
| Shared code usage | [shared/README.md](../shared/README.md) · [CODE_SHARING_GUIDE.md](CODE_SHARING_GUIDE.md) |
| Mobile architecture | [MOBILE_ARCHITECTURE.md](MOBILE_ARCHITECTURE.md) |
| Database and migrations | [DATABASE_SETUP.md](DATABASE_SETUP.md) · [backend/README.md](../backend/README.md) |
| Redis without Docker | [backend/docs/REDIS_SETUP_GUIDE.md](../backend/docs/REDIS_SETUP_GUIDE.md) |
| Super Admin / Staff accounts | [backend/docs/STAFF_ACCOUNTS_GUIDE.md](../backend/docs/STAFF_ACCOUNTS_GUIDE.md) |
