# Commit manifest — 2026-03-30

This document explains **what changed and where**, grouped by area. It complements Git history when a single commit bundles many files. Paths are relative to **`skyline_booking/`**.

---

## 1. Project root

| Path | Notes |
|------|--------|
| `.env.example` | Django, Postgres, Redis, Celery, CORS/CSRF (Expo web `8081`), OAuth (Google/Facebook), email, optional locks/payments. |
| `docker-compose.yml` | Service definitions aligned with local/dev deployment. |
| `README.md` | Quick start, OAuth/CORS/demo seed pointers, doc links, structure. |

---

## 2. Documentation (`docs/`)

| Path | Notes |
|------|--------|
| `DOCUMENTATION_MAP.md` | Index of all docs including Redis Windows, migration guide, troubleshooting. |
| `README.md` | Central doc index. |
| `CHANGELOG_2026-03.md` | Release highlights and upgrade steps. |
| `REDIS_SETUP_WINDOWS.md` | Running Redis on Windows (Docker/WSL/Memurai). |
| `GIT_PUSH_GUIDE.md` | Branching and push workflow (existing). |
| `COMPLETE_PROJECT_GUIDE.md`, `INSTALLATION_GUIDE.md`, `DATABASE_SETUP.md`, etc. | Existing guides; refer for full-stack setup. |

---

## 3. Backend (`backend/`)

### 3.1 Config

| Path | Notes |
|------|--------|
| `config/settings.py` | CORS (including regex for LAN), CSRF, OAuth/social auth, JWT, Channels, Celery. |
| `config/settings_test.py` | Test settings. |
| `config/urls.py` | URL routing including OAuth routes. |
| `config/celery.py`, middleware modules | Celery app, logging, request ID, security middleware. |
| `requirements.txt` | Dependencies (social auth, etc.). |

### 3.2 `apps/accounts/`

| Area | Notes |
|------|--------|
| Models | User fields including `auth_provider`; alignment with migrations. |
| Views / `jwt_views.py` | JWT + OAuth-related endpoints. |
| `views.py` | Google/Facebook OAuth views with appropriate `authentication_classes`. |
| `pipeline.py`, `backends.py` | Social auth pipeline and authentication backends. |
| `oauth_audit.py` | OAuth login logging where applicable. |
| `serializers.py`, `urls.py` | API surface for auth and profile. |
| `migrations/` | Bootstrap, schema alignment, OAuth fields, audit tables. |
| `tests/` | Auth, OAuth, serializers. |

### 3.3 `apps/bookings/`

| Area | Notes |
|------|--------|
| Models, serializers, views, urls | Bookings, holds, reviews; filters and permissions. |
| `management/commands/seed_room_platform_demo.py` | Demo `Platform` + `RoomPlatform` amenities; Postgres sequence fix. |
| `signals_ws.py` | WebSocket-related signals. |
| `migrations/` | Table renames, schema alignment. |

### 3.4 `apps/rooms/`, `apps/payments/`, `apps/door_locks/`, `apps/maintenance/`, `apps/contact/`, `apps/admin/`, `apps/emails/`, `apps/core/`

| Area | Notes |
|------|--------|
| Rooms | Serializers (e.g. `view_type`, amenities), filters, pagination, tests. |
| Payments | Models, services, migrations, webhook flows. |
| Door locks | Lock service, integrations, admin views, card sync, tests. |
| Maintenance / contact / admin | Models, views, tasks, system health, management commands as added. |
| Core | Audit, cache, authentication, permissions, password hashers, middleware. |

### 3.5 Cross-cutting

| Path | Notes |
|------|--------|
| `conftest.py`, `tests/integration/`, `tests/api/`, `tests/security/`, `tests/performance/` | Pytest fixtures and integration/security/performance tests. |
| `docs/MIGRATION_GUIDE.md`, `docs/DataBase-Schema.md` | Migration and schema reference. |
| `scripts/`, `tools/` | Helper scripts (verify migration, etc.). |
| `database/` | SQL or seed assets (if present; review before production use). |

---

## 4. Mobile (`mobile/`)

| Area | Notes |
|------|--------|
| `app/` | Expo Router: `(auth)`, `(tabs)`, `(rooms)`, `(booking)`, `(account)`, `(admin)`, `(staff)` — room detail, checkout, admin surfaces. |
| `src/services/` | API clients: `auth`, `oauth`, `rooms`, `reservations`, `guest-booking`, `door-locks`, `payments`, etc. |
| `src/components/` | UI, room detail (gallery, calendar, amenities), admin, auth, layout. |
| `src/store/`, `src/hooks/` | Zustand stores, auth hydration. |
| `src/i18n/` | Translations (en/ar/ur). |
| `package.json`, `metro.config.js`, `tailwind.config.js` | Dependencies and bundler/tailwind config. |
| `TROUBLESHOOTING.md` | Common Expo/web issues. |

---

## 5. Shared (`shared/`)

| Path | Notes |
|------|--------|
| `store/authStore.ts` | Shared auth state shape aligned with mobile. |

---

## 6. Untracked / generated (review before commit)

Exclude from version control if not needed:

- `backend/celerybeat-schedule` — local Celery Beat database (listed in `.gitignore`).
- Local `.env` — never commit (use `.env.example` only).

---

## 7. How to use this repo after pull

1. **Backend:** `cd backend` → venv → `pip install -r requirements.txt` → `cp ../.env.example ../.env` → migrate → `runserver`.
2. **Mobile:** `cd mobile` → `cp .env.example .env` → `npm install` → `npx expo start`.
3. **Demo room amenities:** `python manage.py seed_room_platform_demo` from `backend/`.
4. **OAuth:** Set `GOOGLE_*` / `FACEBOOK_*` in `.env`; register redirect URIs in provider consoles.

For **line-by-line** history, use `git log`, `git show`, and `git blame` on the paths above.
