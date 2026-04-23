# Complete Project Analysis & Local Validation Guide

**Stayline Luxury Room Booking System** — Full module-by-module analysis and step-by-step guide to validate backend, frontend, database, and Docker locally. Response language: **English**.

---

## Table of Contents

1. [Project Root Structure](#1-project-root-structure)
2. [Backend (Django) — Complete Analysis](#2-backend-django--complete-analysis)
3. [Mobile (React Native / Expo) — Complete Analysis](#3-mobile-react-native--expo--complete-analysis)
4. [Docker & Scripts](#4-docker--scripts)
5. [Environment & Configuration](#5-environment--configuration)
6. [Documentation Index](#6-documentation-index)
7. [How to Validate the Entire System Locally](#7-how-to-validate-the-entire-system-locally)

---

## 1. Project Root Structure

```
skyline_booking/
├── README.md                 # Project overview, quick start, tech stack
├── .env                      # Live env (not in git; copy from .env.example)
├── .env.example              # Template: Django, Postgres, Redis, CORS, staff accounts
├── .env.production.example   # Production env template
├── .env.development          # Optional dev overrides
├── .env.staging              # Optional staging overrides
├── docker-compose.yml        # Backend stack: db, redis, web, celery, celery-beat, nginx
├── docs/                     # All central documentation (see Section 6)
├── backend/                  # Django 5.x API (Section 2)
├── mobile/                   # React Native + Expo app (Section 3)
└── shared/                   # Optional shared TS code (types, store, utils)
```

**Entry points:**

- **Backend:** `backend/manage.py` (CLI), `config.wsgi.application` (HTTP), `config.asgi.application` (HTTP + WebSocket).
- **Mobile:** `mobile/index.js` → `expo-router/entry` → `app/_layout.tsx` → `app/index.tsx` (redirects to `/(tabs)`).

---

## 2. Backend (Django) — Complete Analysis

### 2.1 Config (`backend/config/`)

| File | Purpose |
|------|--------|
| **settings.py** | DB (PostgreSQL), Redis cache, Celery broker/result, Channels layer, JWT (simplejwt), REST_FRAMEWORK (auth, pagination, throttle), CORS, CSRF, security headers, AUTH_USER_MODEL=accounts.User, email, locks, payments. |
| **urls.py** | Root URL config: `/admin/`, `/api/health/`, `/api/integrations/booking-com/ingest/`, `.../report/`, `/metrics/`, `/api/auth/`, `/api/rooms/`, `/api/reservations/`, `/api/locks/`, `/api/transactions/`, `/api/maintenance/`, `/api/admin/`, `/api/integrations/cardlock/`, `/api/contact/`, `/api/faqs/`. |
| **views.py** | Health check (`/api/health/` — DB ping, 200/503), metrics (Prometheus-style plain text). |
| **wsgi.py** | WSGI application for Gunicorn/uWSGI. |
| **asgi.py** | ASGI: HTTP → Django app; WebSocket → Channels with JWT auth, rate limit, inactivity timeout. |
| **celery.py** | Celery app, autodiscover tasks from all apps. |
| **routing.py** | WebSocket URL patterns under `/ws/`. |
| **websocket_middleware.py** | JWT from `?token=`, rate limit (100 msg/min), inactivity (30 min). |
| **middleware.py** | JWTRequestUserMiddleware (sets request.user from Bearer token for /api/). |
| **security_middleware.py** | Security headers (CSP, etc.). |
| **logging_middleware.py** | Request logging, failed login logging. |
| **request_id_middleware.py** | Request ID for tracing. |

### 2.2 API Routes & Data (by app)

**Base URL:** `http://localhost:8000/api` (or your `EXPO_PUBLIC_API_URL` without `/api` for mobile base.)

#### Auth — `apps.accounts` — `/api/auth/`

| Method | Endpoint | Auth | Description | Returns |
|--------|----------|------|-------------|--------|
| POST | register/ | No | Register (email, password, full_name, phone, etc.) | message, user; 201 |
| POST | login/ | No | Login (email, password) | access, refresh, user |
| POST | token/refresh/ | No | Body: `refresh` | access |
| POST | logout/ | Yes | Body: `refresh` (blacklist) | message |
| GET | me/ | Yes | Current user | User object |
| PUT/PATCH | me/ | Yes | Update profile | User object |
| GET/PUT | profile/ | Yes | Alias for me | Same as me |
| PUT | change-password/ | Yes | Body: old_password, new_password | message |
| POST | verify-email/ | No | Body: token | message, user |
| POST | forgot-password/ | No | Body: email | message |
| POST | password-reset/ | No | Alias | Same |
| POST | reset-password/confirm/ | No | Body: token, new_password | message |
| POST | reset-password/ | No | Alias | Same |
| POST | google/ | No | Body: id_token or access_token | access, refresh, user |
| POST | facebook/ | No | Body: access_token | access, refresh, user |

**Security:** Throttling (auth endpoints), account lockout after failed logins, JWT 15 min access / 7 day refresh, refresh blacklist on logout.

---

#### Rooms — `apps.rooms` — `/api/rooms/`

| Method | Endpoint | Auth | Description | Returns |
|--------|----------|------|-------------|--------|
| GET | / | Optional | List rooms (search, filters, ordering, pagination) | Paginated list |
| GET | featured/ | No | Featured rooms | List |
| GET | \<uuid\>/ | No | Room detail by UUID | Room object |
| GET | \<uuid\>/availability/ | No | Query: check_in, check_out | List of dates/availability |
| GET | \<uuid\>/reviews/ | No | Room reviews | Paginated reviews |
| GET | types/ | No | Room types | List |
| GET | types/\<id\>/ | No | Room type detail | Object |
| GET | amenities/ | No | Amenities | List |
| GET | amenities/\<id\>/ | No | Amenity detail | Object |

**Data returned:** Room: id, uuid, room_number, room_type, price_per_night, status, images, amenities, floor_number, max_occupancy, etc.

---

#### Reservations — `apps.bookings` — `/api/reservations/`

| Method | Endpoint | Auth | Description | Returns |
|--------|----------|------|-------------|--------|
| GET | / | Yes | Current user's reservations | Paginated list |
| POST | / | Mixed | Create reservation (serializer depends on guest vs auth) | Reservation object |
| POST | create/ | Mixed | Quick-create (`create_reservation`) | Reservation payload |
| GET | \<pk\>/ | Yes | Reservation detail (integer `pk`) | Reservation object |
| PATCH | \<pk\>/ | Yes | Partial update (staff rules apply) | Reservation object |
| POST | \<pk\>/cancel/ | Yes | Cancel reservation | Success payload |
| GET | \<pk\>/invoice/ | Yes | Invoice summary JSON | Object |
| GET | holds/ | Yes | List holds | List |
| POST | holds/ | Yes | Create hold (Celery expiry) | Hold object |
| GET/POST/PUT/DELETE | holds/\<pk\>/ | Yes | Hold CRUD | Hold object |
| GET | reviews/ | Yes | List reviews | List |
| POST | reviews/ | Yes | Create review (`reservation_id` in body) | Review object |
| GET/PUT/PATCH/DELETE | reviews/\<pk\>/ | Yes | Review CRUD | Review object |

**Security:** User sees only own reservations/holds/reviews unless staff; create requires valid room and dates.

---

#### Door locks — `apps.door_locks` — `/api/locks/`

| Method | Endpoint | Auth | Description | Returns |
|--------|----------|------|-------------|--------|
| GET | / | Yes (lock admin) | List locks | Paginated list |
| GET | \<pk\>/ | Yes | Lock detail (`DoorLock` id) | Object |
| POST | \<pk\>/unlock/ | Yes | Unlock | Status |
| POST | \<pk\>/lock/ | Yes | Lock | Status |
| GET | \<pk\>/status/ | Yes | Lock status | Object |
| POST | \<pk\>/card/ | Yes (lock admin) | Register card | Object |
| POST | \<pk\>/card/remove/ | Yes (lock admin) | Body: `card_id` | Message |
| GET | \<pk\>/access_logs/ | Yes | Access logs | List / paginated |
| POST | \<pk\>/generate-code/ | Yes | Generate temporary code | Object |

**Security:** Throttle on unlock/lock; `user_can_access_lock` for non-admin actions.

---

#### Payments / transactions — `apps.payments` — `/api/transactions/`

| Method | Endpoint | Auth | Description | Returns |
|--------|----------|------|-------------|--------|
| POST | create/ | Yes | Record completed **ledger** payment | Object |
| GET | payments/ | Yes | List user's gateway payments | List |
| GET | payments/\<uuid\>/ | Yes | Payment detail | Object |
| POST | payments/create/ | Yes | Initiate gateway payment | Payment / redirect |
| POST | payments/\<uuid\>/verify/ | Yes | Verify with gateway | Object |
| POST | payments/\<uuid\>/refund/ | Yes | Body: optional amount | Object |
| GET | logs/, types/, sources/ | Yes | Transaction metadata | Lists |
| POST | webhook/ | No (CSRF exempt) | Gateway webhook (signature verified) | 200 |

**Security:** Webhook validates signature (`PAYMENT_WEBHOOK_SECRET`); user can only access own payments.

---

#### Maintenance — `apps.maintenance` — `/api/maintenance/`

| Method | Endpoint | Auth | Description | Returns |
|--------|----------|------|-------------|--------|
| GET | / | Yes | List schedules | List |
| POST | / | Yes | Create (scheduled_by = user) | Object |
| GET | \<pk\>/ | Yes | Detail (integer id) | Object |
| PUT/PATCH | \<pk\>/ | Yes | Update | Object |
| DELETE | \<pk\>/ | Yes | Delete | 204 |
| POST | \<pk\>/start/ | Yes | Status → in_progress | Object |
| POST | \<pk\>/complete/ | Yes | Status → completed | Object |
| POST | \<pk\>/cancel/ | Yes | Status → cancelled | Object |

---

#### Admin — `apps.admin` — `/api/admin/`

**Permission:** IsAdminDashboardUser (is_staff or role in super_admin, manager, receptionist). Some actions (e.g. settings, customer block/role) require IsSuperAdmin.

| Resource | Endpoints | Description |
|----------|-----------|-------------|
| stats | GET stats/, stats/bookings-trend/, stats/revenue-trend/, stats/occupancy-rate/, stats/today/ | Dashboard stats |
| bookings | GET/PATCH, POST .../refund/, GET .../export/ | List, update status, refund, export |
| rooms | GET, GET \<id\>, POST bulk-update/, POST \<id\>/maintenance/ | List, detail, bulk, maintenance |
| customers | GET, GET \<id\>, POST \<id\>/block/, POST \<id\>/unblock/ | List, detail, block/unblock |
| reports | GET revenue/, occupancy/, customers/, POST export/ | Reports and export |
| settings | GET, PUT | Site settings |

**Data returned:** JSON; list endpoints paginated; export returns file (CSV/PDF etc. as implemented).

---

#### Contact & FAQ — `apps.contact` — `/api/contact/`, `/api/faqs/`

| Method | Endpoint | Auth | Description | Returns |
|--------|----------|------|-------------|--------|
| POST | /api/contact/ | No | Contact form (name, email, phone, subject, message, optional attachment) | message; 201 |
| GET | /api/faqs/ | No | List active FAQs | Array of {id, question, answer, category, order} |

**Security:** Public; contact throttled (anon rate).

---

### 2.3 Backend Security Summary

- **Authentication:** JWT (Bearer) for API; Session for admin; OAuth (Google/Facebook) via allauth.
- **Authorization:** DRF IsAuthenticated default; admin uses IsAdminDashboardUser / IsSuperAdmin; per-view overrides (AllowAny for register, login, health, contact, faqs, webhook).
- **CORS:** CORS_ALLOWED_ORIGINS + regex for exp://, skyline://, localhost.
- **Rate limiting:** Throttle classes per view (anon, user, password_reset, lock_control).
- **Password:** Django validators + custom PasswordStrengthValidator (8+ chars, upper, lower, number, special).
- **Logging:** Request logging, failed login logging; optional Sentry.

### 2.4 Backend Entry Point & Run

- **CLI:** `python manage.py runserver` (development), `python manage.py migrate`, `python manage.py createsuperuser`, etc.
- **Production:** Gunicorn: `gunicorn config.wsgi:application --bind 0.0.0.0:8000`.
- **ASGI (WebSocket):** `config.asgi.application` (Channels); WebSocket URL e.g. `ws://localhost:8000/ws/...?token=<access_token>`.

---

## 3. Mobile (React Native / Expo) — Complete Analysis

### 3.1 Entry & Layout

| File | Purpose |
|------|--------|
| **mobile/index.js** | Entry: sets up env, imports `expo-router/entry` (no global.css to avoid Metro @import issues). |
| **app/_layout.tsx** | Root layout: PaperProvider, SafeAreaProvider, QueryClientProvider, initI18n, fonts (Tajawal, Noto Urdu), theme, RTL; AppNavigator wraps Stack (expo-router). |
| **app/index.tsx** | Redirects to `/(tabs)`. |

### 3.2 App Routes (Expo Router)

| Segment | Files | Purpose |
|---------|--------|--------|
| **(tabs)** | _layout.tsx, index.tsx, rooms.tsx, bookings.tsx, profile.tsx, about.tsx, contact.tsx | Main tabs: Explore, Rooms, Bookings, Profile, About, Contact |
| **(auth)** | _layout.tsx, login.tsx, register.tsx, forgot-password.tsx, reset-password.tsx, verify-email.tsx, terms.tsx | Login, register, password reset, verify email |
| **(rooms)** | _layout.tsx, index.tsx, [id].tsx | Rooms list, room detail |
| **(booking)** | _layout.tsx, checkout.tsx, confirmation.tsx | Checkout flow, confirmation |
| **(account)** | _layout.tsx, profile.tsx, bookings.tsx, booking/[id].tsx, wishlist.tsx, settings.tsx | Account: profile, bookings, wishlist, settings |
| **(admin)** | _layout.tsx, dashboard.tsx, rooms.tsx, bookings.tsx, customers.tsx, roles.tsx, reports.tsx, settings.tsx | Admin dashboard (protected by role) |

### 3.3 Mobile Source (`src/`)

| Folder/File | Purpose |
|-------------|--------|
| **services/api.ts** | Axios instance (baseURL from EXPO_PUBLIC_API_URL), JWT from SecureStore (web: localStorage), FormData Content-Type fix; 401 interceptor (refresh token, retry). |
| **services/auth.service.ts** | login, register, logout, getProfile, changePassword, forgotPassword, resetPassword, clearTokens. |
| **services/rooms.service.ts** | getFeaturedRooms, getRooms, getRoomById, getRoomAvailability, getRoomReviews, createBooking. |
| **services/bookings.service.ts** | getBookings, getBookingById, cancelBooking. |
| **services/admin.service.ts** | Dashboard stats, bookings, rooms, customers, reports, settings (all under /api/admin/). |
| **services/contact.service.ts** | submitContactForm (POST /api/contact/), getFaqs (GET /api/faqs/). |
| **services/payment.service.ts** | Mock processPayment (replace with real gateway). |
| **store/authStore.ts** | Zustand + persist (SecureStore): user, token, isAuthenticated; login, logout, setUser. |
| **store/bookingStore.ts** | Re-export from shared. |
| **store/paymentStore.ts** | paymentMethod, cardDetails, billingAddress, isProcessing, paymentStatus, resetPayment. |
| **store/permissionsStore.ts** | permissions by resource, setPermissions (used by usePermissions). |
| **store/uiStore.ts** | sidebarOpen, theme, notifications. |
| **store/languageStore.ts** | currentLanguage, isRTL, setLanguage (persist AsyncStorage). |
| **navigation/AppNavigator.tsx** | Redirects unauthenticated to (auth)/login, authenticated in (auth) to (tabs); handles (admin) access. |
| **navigation/LinkingConfig.ts** | Deep link prefixes (stayline://, https://skylinetours.com). |
| **navigation/types.ts** | RootStackParamList, AuthStackParamList, MainTabParamList (TypeScript). |
| **i18n/index.ts** | initI18n, en/ar/ur, RTL for ar, persist language (AsyncStorage). |
| **hooks/** | useAuth, useTranslation, useWebSocket, useDebounce, usePagination, usePermissions. |
| **utils/** | date, currency, validation, storage, navigation helpers. |
| **validators/** | auth, booking, payment, contact, room-import (Zod; i18n error keys). |
| **components/** | layout (Header, Footer), home sections, ui (Button, Input, etc.), contact (FAQAccordion). |
| **lib/** | Inlined shared: types, api, auth.service, authStore, bookingStore (used by store/ and shared.ts). |

### 3.4 Mobile Environment

- **.env / .env.example:** EXPO_PUBLIC_API_URL (e.g. http://localhost:8000/api), EXPO_PUBLIC_WS_URL (ws://localhost:8000/ws), EXPO_PUBLIC_WEB_URL, EXPO_PUBLIC_APP_SCHEME, optional Sentry/Firebase.

---

## 4. Docker & Scripts

### 4.1 Docker Compose (`docker-compose.yml`)

| Service | Image/Context | Purpose |
|---------|----------------|--------|
| **db** | postgres:15-alpine | PostgreSQL; POSTGRES_* env; volume postgres_data; healthcheck pg_isready. |
| **redis** | redis:7-alpine | Redis; volume redis_data; healthcheck redis-cli ping. |
| **web** | build: ./backend | Django: migrate, collectstatic, Gunicorn on 8000; env_file .env; POSTGRES_HOST=db, REDIS_URL=redis://redis:6379; volumes static/media; healthcheck /api/health/. |
| **celery** | build: ./backend | Celery worker; same env as web. |
| **celery-beat** | build: ./backend | Celery beat (DatabaseScheduler). |
| **nginx** | nginx:alpine | Ports 80, 443; proxies to web; static/media volumes. |

**Note:** Mobile app is not in Docker; run with `npx expo start` (and `npm run web` for web).

### 4.2 Scripts (package.json, backend)

- **Mobile:** start, android, ios, web, web:clear, build, typecheck, lint.
- **Backend:** Via manage.py: runserver, migrate, createsuperuser, create_staff_user (if implemented), celery (worker/beat).

---

## 5. Environment & Configuration

### 5.1 Root `.env` (backend / Docker)

| Variable | Purpose |
|----------|--------|
| DJANGO_SECRET_KEY | Django secret (min 50 chars). |
| DJANGO_DEBUG | True/False. |
| ALLOWED_HOSTS | Comma-separated hosts. |
| POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_HOST, POSTGRES_PORT | Database. |
| REDIS_URL, CELERY_BROKER_URL, CELERY_RESULT_BACKEND | Redis and Celery. |
| CORS_ALLOWED_ORIGINS, CSRF_TRUSTED_ORIGINS | Frontend/mobile origins. |
| FRONTEND_URL, EMAIL_VERIFY_URL, PASSWORD_RESET_URL | Links in emails. |
| DEFAULT_FROM_EMAIL, SERVER_EMAIL, EMAIL_BACKEND, SENDGRID_API_KEY | Email. |
| USE_LOCAL_CACHE | 1 = in-memory cache and no Redis (dev). |
| ADMIN_*, MANAGER_*, RECEPTIONIST_*, MAINTENANCE_* | Optional staff account creation. |

### 5.2 Mobile `.env`

| Variable | Purpose |
|----------|--------|
| EXPO_PUBLIC_API_URL | Backend API base (e.g. http://localhost:8000/api). |
| EXPO_PUBLIC_WS_URL | WebSocket (e.g. ws://localhost:8000/ws). |
| EXPO_PUBLIC_WEB_URL | Web app URL (e.g. http://localhost:8081). |
| EXPO_PUBLIC_APP_SCHEME | Deep link scheme (e.g. stayline). |

---

## 6. Documentation Index

| Document | Path | Purpose |
|----------|------|--------|
| README | skyline_booking/README.md | Overview, quick start, structure. |
| Documentation map | docs/DOCUMENTATION_MAP.md | Where each doc lives. |
| File structure | docs/FILE_STRUCTURE.md | File tree, URL mounts. |
| Project overview | docs/PROJECT_OVERVIEW.md | Module-by-module. |
| Architecture | docs/ARCHITECTURE.md | System design. |
| API reference | docs/API_REFERENCE.md | REST endpoints. |
| Installation | docs/INSTALLATION_GUIDE.md | Step-by-step setup. |
| Database setup | docs/DATABASE_SETUP.md | DB creation, migrations. |
| Mobile architecture | docs/MOBILE_ARCHITECTURE.md | Nav, state, API. |
| Backend README | backend/README.md | Apps, commands, env. |
| API testing (Thunder Client) | backend/docs/API_TESTING_THUNDER_CLIENT.md | Test all APIs. |
| Backend testing | backend/docs/TESTING.md | Pytest, coverage. |
| Mobile README | mobile/README.md | Expo, EAS, troubleshooting. |

---

## 7. How to Validate the Entire System Locally

Follow these steps in order to ensure backend, database, Redis, mobile (and optionally Docker) all work correctly.

### Step 1: Prerequisites

- **Python 3.11+**, **Node.js 18+**, **PostgreSQL 14+**, **Redis 7+** (or USE_LOCAL_CACHE=1 to skip Redis).
- Optional: Docker & Docker Compose for backend stack only.

### Step 2: Database

1. Create database and user (see docs/DATABASE_SETUP.md):
   - Database name, user, password matching `.env` (POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_HOST, POSTGRES_PORT).
2. From `skyline_booking/backend` (venv active):
   ```bash
   python manage.py migrate
   ```
3. Optional: create superuser and staff:
   ```bash
   python manage.py createsuperuser
   ```
   Use backend/docs/STAFF_ACCOUNTS_GUIDE.md if you have create_staff_user.

### Step 3: Backend

1. Copy env:
   ```bash
   cd skyline_booking
   cp .env.example .env
   ```
   Edit `.env`: set POSTGRES_* and REDIS_URL (or USE_LOCAL_CACHE=1).
2. Run backend:
   ```bash
   cd skyline_booking/backend
   python -m venv .venv
   # Windows: .venv\Scripts\activate
   # macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   python manage.py runserver
   ```
3. **Validate:**
   - Open http://localhost:8000/api/health/ → JSON with `"status": "ok"`, `"database": "ok"`.
   - Open http://localhost:8000/admin/ → login with superuser.
   - Optional: use backend/docs/API_TESTING_THUNDER_CLIENT.md to hit auth, rooms, bookings (get token from login, then use Bearer in headers).

### Step 4: Redis (optional)

- If not using USE_LOCAL_CACHE: start Redis (e.g. `redis-server` or Docker).
- Run Celery (optional for full flow):
  ```bash
  cd skyline_booking/backend
  celery -A config worker -l info
  ```
  And in another terminal: `celery -A config beat -l info` (for scheduled tasks).

### Step 5: Mobile

1. Copy env:
   ```bash
   cd skyline_booking/mobile
   cp .env.example .env
   ```
   Set `EXPO_PUBLIC_API_URL=http://localhost:8000/api` and `EXPO_PUBLIC_WS_URL=ws://localhost:8000/ws`.
2. Install and run:
   ```bash
   npm install
   npx expo start --web --clear
   ```
   Or `npx expo start` then press `w` for web, or `a`/`i` for Android/iOS.
3. **Validate:**
   - Web: http://localhost:8081 → should show app (Explore/Home).
   - Register a user (mobile) → then login → check profile and bookings.
   - Open Rooms → list and room detail should load from API.
   - If 500 on bundle: see INSTALLATION_GUIDE.md “Mobile web: 500 on index.bundle” (e.g. EXPO_NO_SENTRY_METRO=1, clear cache).

### Step 6: End-to-End Checks

| Check | How |
|-------|-----|
| API health | GET http://localhost:8000/api/health/ → 200, database ok. |
| Auth | Register and login from app; then GET http://localhost:8000/api/auth/me/ with Bearer token → 200, user object. |
| Rooms | In app: Rooms tab → list; open a room → detail and availability. |
| Bookings | Create a booking from app (room, dates, guest) → appears in Bookings tab and in Django admin. |
| Contact | Contact tab → submit form → 201 from POST /api/contact/; check backend logs or admin. |
| FAQs | GET http://localhost:8000/api/faqs/ → JSON array. |
| Admin | Login as staff/super_admin → Profile → Admin Dashboard → dashboard, rooms, bookings, customers. |

### Step 7: Docker (optional)

From `skyline_booking/`:

```bash
cp .env.example .env
docker compose up -d
```

- Check health: `curl http://localhost:8000/api/health/` (or open in browser; port 80 if nginx is used).
- Migrate already runs in web service; create superuser inside container if needed: `docker compose exec web python manage.py createsuperuser`.

### Step 8: Troubleshooting

- **Database connection refused:** PostgreSQL running? POSTGRES_HOST/PORT correct? .env in project root?
- **Redis connection refused:** Start Redis or set USE_LOCAL_CACHE=1.
- **CORS errors from mobile:** Add your app origin to CORS_ALLOWED_ORIGINS (e.g. http://localhost:8081).
- **401 on API:** Token expired? Use refresh token (mobile does this in api.ts interceptor); or login again.
- **Mobile white screen / 500 on bundle:** See docs/INSTALLATION_GUIDE.md (syntax error in app, EXPO_NO_SENTRY_METRO=1, clear cache).
- **WebSocket:** Use `ws://localhost:8000/ws/...?token=<access_token>`; ensure Channels and Redis (or in-memory) are configured.

---

## Quick Reference: All API Base Paths

| Prefix | App | Auth |
|--------|-----|------|
| /admin/ | Django admin | Session (superuser) |
| /api/health/ | config.views | No |
| /metrics/ | config.views | No |
| /api/auth/* | accounts | Mixed (register/login no; me yes) |
| /api/rooms/* | rooms | Most public |
| /api/reservations/* | bookings | Mixed (list/create rules per view) |
| /api/locks/* | door_locks | Yes |
| /api/transactions/* | payments | Yes except webhook |
| /api/integrations/booking-com/* | bookings (ingest views) | Bearer ingest secret / staff rules for report |
| /api/integrations/cardlock/* | door_locks | Shared secret (see settings) |
| /api/maintenance/* | maintenance | Yes |
| /api/admin/* | admin | Admin dashboard user |
| /api/contact/ | contact | No |
| /api/faqs/ | contact | No |

---

*This document is the single place for full project analysis and local validation steps. For deeper detail on a module, use the referenced docs (API_REFERENCE, ARCHITECTURE, backend README, etc.).*
