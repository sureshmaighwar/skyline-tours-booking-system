<p align="center">
  <img src="https://img.shields.io/badge/Stayline-Luxury%20Booking-0ea5e9?style=for-the-badge&labelColor=0c4a6e" alt="Stayline" />
</p>

<h1 align="center">🏨 Stayline Luxury Room Booking System</h1>

<p align="center">
  <strong>Luxury Rooms, Suites & Apartments</strong> — Django REST API + React Native (Expo) mobile app
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-3.1-8b5cf6?style=flat-square" alt="Version" />
  <img src="https://img.shields.io/badge/Django-5.x-092e20?style=flat-square&logo=django" alt="Django" />
  <img src="https://img.shields.io/badge/React%20Native-Expo-000020?style=flat-square&logo=expo" alt="Expo" />
  <img src="https://img.shields.io/badge/PostgreSQL-15+-336791?style=flat-square&logo=postgresql" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Redis-7+-dc382d?style=flat-square&logo=redis" alt="Redis" />
  <img src="https://img.shields.io/badge/license-Proprietary-64748b?style=flat-square" alt="License" />
</p>

<p align="center">
  <sub>Backend API (unchanged) · Mobile-first client · Auth, rooms, bookings, payments, smart locks</sub>
</p>

---

## 📑 Table of contents

| | |
|---|---|
| [📱 Mobile app](#-mobile-app) | [📚 Documentation](#-documentation) |
| [🏃 Quick start](#-quick-start) | [🗂️ Project structure](#️-project-structure) |
| [🛠️ Tech stack](#️-tech-stack) | [⚙️ Environment](#️-environment) |
| [🔀 Push to GitHub](docs/GIT_PUSH_GUIDE.md) | Branch strategy, commits, script |
| [📜 Changelog (Mar 2026)](docs/CHANGELOG_2026-03.md) | OAuth, CORS, migrations, demo seed |
| [📋 Change manifest](docs/COMMIT_MANIFEST_2026-03-30.md) | What each area of the repo covers |

---

## ✨ What’s inside

> **One backend, one mobile app.**  
> The **Django REST API** powers auth, rooms, bookings, door locks, and payments. The **React Native + Expo** app is the primary client — iOS, Android, and web from a single codebase.

| | Feature |
|---|--------|
| 🔐 | **Auth** — JWT, email verification, password reset, Google/Facebook OAuth (configure `.env`) |
| 🛏️ | **Rooms** — Catalog, availability, amenities |
| 📅 | **Bookings** — Reservations, holds, reviews |
| 🔒 | **Smart locks** — Unlock, access logs, card management |
| 💳 | **Payments** — Gateway integration, webhooks, refunds |
| 🔧 | **Maintenance** — Room schedules (cleaning, repair, inspection) |
| 🧳 | **OTA & locks sync** — Booking.com JSON/HTTP ingest, CardLock HTTP/MDB, Celery/Task Scheduler ([docs](docs/AUTO_SYNC_QUICKSTART.md)) |

---

## 📱 Mobile app

The **mobile app** is the main user-facing client. It uses the Django API for auth, rooms, bookings, and payments.

| Topic | Link |
|-------|------|
| 📲 **Mobile setup & run** | [mobile/README.md](mobile/README.md) |
| ⚡ **Quick start (5 min)** | [mobile/QUICK_START.md](mobile/QUICK_START.md) |
| 🏗️ **Mobile architecture** | [docs/MOBILE_ARCHITECTURE.md](docs/MOBILE_ARCHITECTURE.md) |
| 📦 **Shared code** | [shared/README.md](shared/README.md) · [docs/CODE_SHARING_GUIDE.md](docs/CODE_SHARING_GUIDE.md) |

**Run locally:**

```bash
cd skyline_booking/mobile
npm install
npx expo start          # Dev server
npm run ios             # iOS simulator
npm run android         # Android emulator
npm run web             # Web (Expo)
```

**Build (EAS):** See [mobile/README.md#build](mobile/README.md#build) for `eas build` profiles.

---

## 📚 Documentation

| Document | Description |
|----------|-------------|
| [📋 DOCUMENTATION_MAP](docs/DOCUMENTATION_MAP.md) | **Start here** — where to find each doc |
| [📂 FILE_STRUCTURE](docs/FILE_STRUCTURE.md) | File tree and URL mount points |
| [📖 PROJECT_OVERVIEW](docs/PROJECT_OVERVIEW.md) | Module-by-module analysis |
| [🧩 Monorepo & external modules](docs/MONOREPO_AND_EXTERNAL_MODULES.md) | Git root, `website_sync`, `booking.com_scraping`, integration map |
| [🏛️ ARCHITECTURE](docs/ARCHITECTURE.md) | System design, data flow, app roles |
| [🔌 API_REFERENCE](docs/API_REFERENCE.md) | REST endpoints (auth, rooms, bookings, locks, payments, maintenance) |
| [📥 INSTALLATION_GUIDE](docs/INSTALLATION_GUIDE.md) | Step-by-step setup (Python, Postgres, Redis, Node, Docker) |
| [🗄️ DATABASE_SETUP](docs/DATABASE_SETUP.md) | Database creation and Django migrations |
| [🔄 MIGRATION_GUIDE](backend/docs/MIGRATION_GUIDE.md) | Schema alignment and migration notes (backend) |
| [🔴 REDIS (Windows)](docs/REDIS_SETUP_WINDOWS.md) | Redis via Docker/WSL/Memurai for local dev |
| [🖥️ Backend README](backend/README.md) | Django apps, commands, environment |
| [🧪 Backend API testing](backend/docs/API_TESTING_THUNDER_CLIENT.md) | Thunder Client (URLs, body, headers) |
| [📱 Mobile README](mobile/README.md) | React Native + Expo, EAS build, troubleshooting |
| [🏗️ Mobile architecture](docs/MOBILE_ARCHITECTURE.md) | Navigation, state, API, offline, security |
| [⚠️ Misfunctions & remediation](docs/MISFUNCTIONS_AND_REMEDIATION.md) | Known production issues (web deploy, navigation, Reanimated, logout, images, infra) — causes & fixes |
| [🔐 Security rotation runbook](docs/SECURITY_ROTATION_RUNBOOK.md) | Rotate OAuth, DB, SendGrid, Django secret, CardLock/Booking ingest — ops steps (no secrets in repo) |
| [📦 Code sharing](docs/CODE_SHARING_GUIDE.md) | Shared vs platform-specific |
| [🔄 Migration guide](docs/MOBILE_MIGRATION_GUIDE.md) | Why React Native, what changed, what stayed same |
| [🔀 Push to GitHub](docs/GIT_PUSH_GUIDE.md) | Branches, `push_to_github.bat`, [COMMIT_MANIFEST_2026-04-14.md](docs/COMMIT_MANIFEST_2026-04-14.md) |

---

## 🏃 Quick start

### 1️⃣ Backend

```bash
cd skyline_booking/backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example ../.env
# Edit ../.env with your DB and Redis settings
python manage.py migrate
python manage.py seed_room_platform_demo   # optional: demo amenities on RoomPlatform rows
python manage.py runserver
```

| | URL |
|---|-----|
| 🌐 **API** | http://localhost:8000 |
| 👤 **Admin** | http://localhost:8000/admin |

### 2️⃣ Mobile app

```bash
cd skyline_booking/mobile
cp .env.example .env
# Edit .env: EXPO_PUBLIC_API_URL=http://localhost:8000/api, EXPO_PUBLIC_WS_URL=ws://localhost:8000/ws
npm install
npx expo start
```

Run on iOS simulator, Android emulator, or device via Expo Go.  
→ **Full setup:** [mobile/README.md](mobile/README.md) · **5-minute:** [mobile/QUICK_START.md](mobile/QUICK_START.md)

### 3️⃣ Docker (optional)

From project root:

```bash
cp .env.example .env
docker compose up -d
```

**Booking.com file ingest in Docker:** merge the scraper output mount (see [docs/AUTO_SYNC_QUICKSTART.md](docs/AUTO_SYNC_QUICKSTART.md)):

```bash
docker compose -f docker-compose.yml -f docker-compose.sync.yml up -d
```

| Service | Endpoint |
|---------|----------|
| Backend | http://localhost:8000 |
| PostgreSQL | localhost:5432 |
| Redis | localhost:6379 |

**Auto-sync scripts:** [scripts/setup_auto_sync.bat](scripts/setup_auto_sync.bat) / [scripts/setup_auto_sync.sh](scripts/setup_auto_sync.sh) and [scripts/windows/](scripts/windows/) — see [docs/AUTO_SYNC_QUICKSTART.md](docs/AUTO_SYNC_QUICKSTART.md) and [docs/COMMIT_MANIFEST_2026-04-14.md](docs/COMMIT_MANIFEST_2026-04-14.md).

---

## 🗂️ Project structure

```
skyline_booking/
├── backend/                 # Django 5.x API (see backend/config/urls.py for routes)
│   ├── config/              # settings, urls, asgi, wsgi, celery
│   ├── apps/
│   │   ├── accounts/        # Auth & users
│   │   ├── rooms/           # Room catalog & availability
│   │   ├── bookings/        # Reservations, OTA ingest helpers, Celery tasks
│   │   ├── door_locks/      # Smart locks + CardLock ingest
│   │   ├── payments/        # Payments & gateway
│   │   ├── maintenance/     # Maintenance schedules
│   │   ├── admin/           # Staff dashboard API (/api/admin/)
│   │   ├── contact/         # Contact + FAQs
│   │   ├── emails/          # Templates & delivery
│   │   └── core/            # Middleware, throttling
│   ├── manage.py
│   └── requirements.txt
├── booking.com_scraping/    # Booking.com Gmail + extranet scraper → HTTP ingest
│   ├── main.py
│   ├── output/              # bookings_state.json, reports (local)
│   └── README.md
├── mobile/                   # React Native + Expo (Expo Router)
│   ├── app/
│   │   ├── (auth)/          # login, register, passwords, verify
│   │   ├── (tabs)/          # guest: home, rooms, bookings, profile, …
│   │   ├── (rooms)/         # catalog + [id]
│   │   ├── (booking)/       # checkout, confirmation
│   │   ├── (account)/       # guest account screens
│   │   ├── (admin)/         # staff dashboard (reservations, locks, …)
│   │   └── (staff)/         # housekeeping / maintenance
│   ├── src/
│   ├── assets/
│   └── app.json / eas.json / package.json
├── shared/                   # Shared TS (types, services, store, validators)
├── docs/                     # Central documentation (FILE_STRUCTURE, API_REFERENCE, …)
├── scripts/                  # deploy, migrate, auto-sync (bat/sh/ps1)
├── docker-compose*.yml       # dev, prod, hub, sync, agents overlays
├── .env.example
├── push_to_github.bat        # Optional Git helper
└── README.md
```

Full tree and URL table: **[docs/FILE_STRUCTURE.md](docs/FILE_STRUCTURE.md)**.

---

## 🛠️ Tech stack

<table>
<tr>
<td width="50%">

**Backend**

- **Django 5.x** — Web framework  
- **Django REST Framework** — REST API  
- **Django Channels** — WebSockets (ASGI)  
- **Celery** — Task queue (Redis broker)  
- **PostgreSQL** — Database  
- **Redis** — Cache, Celery broker, Channel layer  
- **CORS** — Allowed origins from `.env`  
- **JWT** — `djangorestframework-simplejwt`  

</td>
<td width="50%">

**Mobile**

- **React Native** — Mobile UI  
- **Expo** — Build tooling, OTA, native modules  
- **Expo Router** — File-based routing  
- **TypeScript** — Typing  
- **React Navigation** — Stack & bottom tabs  
- **React Native Paper** — UI components  
- **NativeWind** — Tailwind for RN  
- **Zustand** — State · **Axios** — API · **Zod** — Validation  
- **Expo Secure Store** — Token storage  
- **Expo Notifications** — Push notifications  

</td>
</tr>
</table>

---

## 📋 Prerequisites

| | Requirement |
|---|--------------|
| 🐍 | Python 3.11+ |
| 📦 | Node.js 18+ |
| 🐘 | PostgreSQL 14+ |
| 🔴 | Redis 7+ |
| 📱 | Expo CLI (optional: `npx expo`) |

---

## ⚙️ Environment

Copy **`.env.example`** → **`.env`** in project root (backend). Copy **`mobile/.env.example`** → **`mobile/.env`** for the app.

| Layer | Key variables |
|-------|----------------|
| **Backend** | `DJANGO_SECRET_KEY`, `POSTGRES_*`, `REDIS_URL`, `CELERY_*`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET` · **OTA / locks:** `BOOKING_COM_STATE_JSON_PATH`, `BOOKING_COM_INGEST_SECRET`, `CARDLOCK_INGEST_SECRET`, `CARDLOCK_DATABASE_PATH` (optional, Windows MDB) — see `.env.example` and [docs/AUTO_SYNC_QUICKSTART.md](docs/AUTO_SYNC_QUICKSTART.md) |
| **Mobile** | `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WS_URL`, `EXPO_PUBLIC_APP_SCHEME` · optional: `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_FIREBASE_API_KEY` |

**CORS / Expo web:** The browser `Origin` must match an allowed entry (including host **and** port). `localhost` and `127.0.0.1` are different origins. For Expo web on port **8081**, include both `http://localhost:8081` and `http://127.0.0.1:8081` in `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` in `.env`. LAN device testing is supported via regex in Django settings when not using open CORS.

**Demo amenities:** After rooms exist, run `python manage.py seed_room_platform_demo` from `backend/` to attach a demo platform listing with Wi‑Fi, TV, balcony, etc. (PostgreSQL sequence issues are handled automatically when possible).

---

<p align="center">
  <strong>Proprietary</strong> — Stayline
</p>

<p align="center">
  <sub>Room Booking System v3.1 — see docs/CHANGELOG_2026-03.md</sub>
</p>
