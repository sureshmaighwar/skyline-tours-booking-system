# Full Repository Audit (2026-02-24)

This document is a fresh, code-verified audit of `skyline_booking/` covering backend, mobile (React Native), shared package, Docker/infra, env/config, scripts, API routes, security controls, and runtime entry points.

---

## 1) Scope and Method

- Scope: `backend/`, `mobile/`, `shared/`, root env/docker/ci/scripts, and docs inventory.
- Method:
  - Verified code entry points and route registration from source files.
  - Cross-checked API behavior from `urls.py`, `views.py`, and serializer/model contracts.
  - Reviewed security middleware, auth backend, throttling, JWT/session setup, webhook validation, and websocket auth/rate limits.
  - Mapped infra from Docker Compose, Dockerfiles, and GitHub workflows.
- Existing comprehensive docs are already present; this file is an audit-style consolidated view with findings and risks.

---

## 2) Top-Level Repository Inventory

Core areas identified:

- `backend/` (Django 5 + DRF + Channels + Celery)
- `mobile/` (Expo Router + React Native + TypeScript)
- `shared/` (cross-platform TypeScript package)
- `docs/` (extensive existing documentation set)
- Root infra/config:
  - `.env.example`, `.env.development`, `.env.staging`, `.env.production.example`
  - `docker-compose.yml`, `docker-compose.dev.yml`, `docker-compose.prod.yml`, `docker-compose.hub.yml`
  - `.github/workflows/*.yml`
  - `push-to-github.bat`

Notable point:

- No separate web `frontend/` folder; primary client is `mobile/` with web target via Expo.

---

## 3) Backend Audit (`backend/`)

### 3.1 Entry Points and Runtime

- CLI entry: `backend/manage.py`
- WSGI: `backend/config/wsgi.py`
- ASGI + WebSocket pipeline: `backend/config/asgi.py`
  - Uses `ProtocolTypeRouter` with:
    - HTTP: Django ASGI app
    - WebSocket: `AllowedHostsOriginValidator` + custom websocket middleware chain
- Celery app: `backend/config/celery.py`
- Docker runtime bootstrap: `backend/entrypoint.sh` + `backend/wait-for-it.sh`

### 3.2 Settings, Environment, and Boot Behavior

From `backend/config/settings.py`:

- Loads env from root `.env` via `python-dotenv`.
- DB: PostgreSQL by default; in-memory SQLite for test mode.
- Cache:
  - Redis cache by default.
  - LocMem fallback when `USE_LOCAL_CACHE=1`.
- Channels:
  - Redis channel layer by default.
  - In-memory layer when local cache mode is on.
- Celery:
  - Broker/result backend from env.
  - Beat schedule includes holds expiry, reminders, checkout thank-you, payment timeout and reminder jobs.
- Auth:
  - `AUTH_USER_MODEL = accounts.User`
  - JWT (15m access, 7d refresh)
  - `AUTHENTICATION_BACKENDS` includes email backend + model backend + allauth backend.
- DRF defaults:
  - JWT + Session auth.
  - Global default permission: authenticated.
  - Pagination and filter backends enabled.
  - Global throttle rates configured.
- CORS/CSRF:
  - Explicit allow list + regexes for Expo/custom scheme dev flows.
- Security headers + secure cookies + HSTS in non-debug.

### 3.3 Root Route Mounting

From `backend/config/urls.py`:

- `/admin/`
- `/api/health/`
- `/metrics/`
- `/api/auth/`
- `/accounts/` (allauth web OAuth endpoints)
- `/api/rooms/`
- `/api/reservations/`
- `/api/locks/`
- `/api/transactions/`
- `/api/integrations/booking-com/ingest/`, `/api/integrations/booking-com/report/`
- `/api/integrations/cardlock/` (CardLock ingest)
- `/api/maintenance/`
- `/api/admin/`
- `/api/contact/`
- `/api/faqs/`

### 3.4 Backend Apps and File-Level Coverage

App inventory (Python files discovered):

- `accounts` (25 files)
- `rooms` (21)
- `bookings` (19)
- `payments` (13)
- `door_locks` (19)
- `maintenance` (10)
- `admin` (9)
- `contact` (11)
- `emails` (7)
- `core` (4)

#### accounts

Key files:

- `apps/accounts/models.py`
- `apps/accounts/serializers.py`
- `apps/accounts/views.py`
- `apps/accounts/backends.py`
- `apps/accounts/throttling.py`
- `apps/accounts/utils.py`
- `apps/accounts/permissions.py`
- `apps/accounts/management/commands/create_staff_user.py`

Functional audit:

- Custom user with UUID, roles, auth provider, verification flag, DOB.
- Email-based login backend supports duplicate-email rows safely by iterating stable query order and password checks.
- Auth endpoints:
  - register, login, logout, refresh, me/profile, change-password, verify-email, forgot/reset-password, google/facebook.
- Throttle + lockout:
  - failed login lockout and dedicated password reset throttle.
- Token utilities for verification/reset with one-time token consumption.

#### rooms

Key files:

- `apps/rooms/models.py`
- `apps/rooms/serializers.py`
- `apps/rooms/views.py`
- `apps/rooms/filters.py`
- `apps/rooms/permissions.py`

Functional audit:

- Room/room type/amenity domain with availability logic.
- API returns standardized envelope in many endpoints: `{ success, data, message? }`.
- Public listing/retrieval; write actions gated to admin/manager.
- Endpoints include `availability`, `availability-check`, `featured`.

#### bookings

Key files:

- `apps/bookings/models.py`
- `apps/bookings/serializers.py`
- `apps/bookings/views.py`
- `apps/bookings/permissions.py`
- `apps/bookings/tasks.py`
- `apps/bookings/signals_ws.py`
- `apps/bookings/consumers.py`

Functional audit:

- Booking + hold + review lifecycle.
- Business logic includes:
  - occupancy/date validation
  - hold conflict checks
  - tax inclusion
  - cancellation + refund policy
  - payment integration bridge via actions
  - invoice endpoint
- Real-time notification hooks to channel groups.

#### payments

Key files:

- `apps/payments/models.py`
- `apps/payments/serializers.py`
- `apps/payments/views.py`
- `apps/payments/payment_service.py`
- `apps/payments/tasks.py`

Functional audit:

- Payment list/retrieve scoped to current user’s bookings.
- Custom actions (mounted under `/api/transactions/`):
  - `create/` (ledger), `payments/create/` (gateway), `payments/<uuid>/verify/`, `payments/<uuid>/refund/`
- Webhook endpoint:
  - CSRF exempt
  - optional HMAC verification
  - optional API key verification
- Payment service encapsulates gateway calls and webhook verification.

#### door_locks

Key files:

- `apps/door_locks/models.py`
- `apps/door_locks/views.py`
- `apps/door_locks/permissions.py`
- `apps/door_locks/lock_service.py`
- `apps/door_locks/encryption.py`
- `apps/door_locks/consumers.py`

Functional audit:

- Lock list/admin operations and user-access checks tied to active bookings.
- Endpoints: unlock, lock, status, card register / `card/remove`, access logs, generate-code (paths use **lock** `pk`).
- Lock control throttled.
- Access attempts logged and broadcast via websocket groups.

#### maintenance

Key files:

- `apps/maintenance/models.py`
- `apps/maintenance/serializers.py`
- `apps/maintenance/views.py`

Functional audit:

- CRUD with explicit state transitions: start, complete, cancel.

#### admin

Key files:

- `apps/admin/urls.py`
- `apps/admin/views.py`
- `apps/admin/permissions.py`
- `apps/admin/serializers.py`

Functional audit:

- Broad admin API surface:
  - dashboard stats/trends
  - bookings/rooms/customers/employees management
  - reports
  - system health
  - settings
- Permission split includes super-admin-only actions for selected operations.

#### contact

Key files:

- `apps/contact/models.py`
- `apps/contact/serializers.py`
- `apps/contact/views.py`
- `apps/contact/services.py`
- `apps/contact/urls.py`, `apps/contact/faq_urls.py`

Functional audit:

- Public contact form submission with optional file attachment.
- Public FAQ listing.
- Public throttling applied.

#### emails/core

- `apps/emails/*` contains queueable notification tasks and send backends/services.
- `apps/core/throttling.py` and validators provide shared infra guards.

---

## 4) API and Data-Return Audit

### 4.1 API Prefix Coverage

- Auth: `/api/auth/*`
- Rooms: `/api/rooms/*`
- Reservations: `/api/reservations/*`
- Locks: `/api/locks/*`
- Payments / transactions: `/api/transactions/*`
- Booking.com HTTP: `/api/integrations/booking-com/*`
- Maintenance: `/api/maintenance/*`
- Admin: `/api/admin/*`
- Contact: `/api/contact/`
- FAQs: `/api/faqs/`

### 4.2 Response Shape Patterns

- Mixed conventions currently coexist:
  - Envelope pattern in many modules: `{ success, data, message? }`
  - Raw DRF responses in others (including some auth and utility endpoints).
- Mobile client already compensates with unwrapping logic in services (`rooms.service.ts`, `bookings.service.ts`, `admin.service.ts`, etc.).

### 4.3 Serializer-Level Validation Highlights

- Auth:
  - password strength and confirmation checks
  - `name` mapping to `first_name/last_name`
- Rooms:
  - room number uniqueness
  - price non-negative
  - date-range validation for availability
- Bookings:
  - room/date/guest count validation
  - overlap and active-hold checks
  - refund policy helper
- Payments:
  - booking UUID + payment method validation

---

## 5) Security Audit (Backend)

### 5.1 Controls Confirmed

- JWT + session authentication enabled.
- Role/permission checks across sensitive write/admin endpoints.
- Per-view and global throttling (including lock control and password reset scopes).
- Security headers middleware:
  - X-Frame-Options
  - X-Content-Type-Options
  - X-XSS-Protection
  - Referrer-Policy
  - CSP (report-only in debug)
  - HSTS in production mode
- Request ID middleware (`X-Request-ID`) and request/security logging middleware.
- WebSocket controls:
  - JWT via query token
  - message rate limit
  - inactivity timeout

### 5.2 Risks / Gaps Noted

- `CSRF_COOKIE_HTTPONLY = False` (explicitly set); acceptable for some flows but raises XSS risk sensitivity.
- Mixed response contracts increase integration complexity and can cause edge-case parsing bugs.
- Duplicate email rows are handled in auth backend, but underlying data still allows ambiguous identities; unique email constraint is preferable.
- Some operational scripts/docs reference forceful git reset on deploy runners (CI deploy scripts), which is normal for immutable deploy, but should be used carefully.

---

## 6) WebSocket and Async Audit

### 6.1 WebSocket Routes

From `config/routing.py`:

- `/ws/locks/`
- `/ws/bookings/`
- `/ws/bookings/<booking_id>/`
- `/ws/rooms/<room_id>/`
- `/ws/notifications/`

### 6.2 Channel Event Flow

- Booking lifecycle notifications:
  - `booking_status_update`
  - `payment_status_update`
  - `new_booking_notification`
- Room availability updates:
  - `room_availability_changed`
- Lock status/access events broadcast to lock/room/admin/user groups.

### 6.3 Background Jobs

- Celery workers + beat configured in compose and settings.
- Scheduled tasks cover booking holds, reminders, payment timeout/reminder, and follow-up emails.

---

## 7) Mobile Audit (`mobile/`)

### 7.1 Entry and App Shell

- Entry: `mobile/index.js`
- Root layout: `mobile/app/_layout.tsx`
  - i18n init before rendering app tree
  - provider stack (query, i18n, paper, safe area)
  - font loading and RTL handling
  - console/log filtering on web for known noisy warnings

### 7.2 Route Groups (Expo Router)

Discovered route groups:

- `(tabs)` home/rooms/bookings/profile/about/contact
- `(auth)` login/register/forgot/reset/verify/terms
- `(rooms)` listing + detail
- `(booking)` checkout + confirmation
- `(account)` profile/settings/bookings/wishlist/booking detail
- `(admin)` dashboard/rooms/bookings/customers/reports/settings/system-health

Auth guard behavior:

- `src/navigation/AppNavigator.tsx` protects `(account)` and `(admin)` groups.
- Public groups remain accessible with in-screen sign-in prompts where needed.

### 7.3 API Client and Auth Persistence

- `src/services/api.ts`:
  - Axios base URL from `EXPO_PUBLIC_API_URL`.
  - Access/refresh token handling.
  - 401 interceptor with refresh attempt and auth clear callback.
  - `skipAuth` support for public endpoints.
- Token storage:
  - native: `expo-secure-store`
  - web: localStorage fallback (`src/store/authStore.ts`)

### 7.4 Feature Services

- `auth.service.ts`: login/register/reset/oauth-related mapping, longer login timeout, i18n-aware errors.
- `rooms.service.ts`: featured/list/detail/availability/reviews/create-booking helpers with response unwrapping.
- `bookings.service.ts`: list/detail/cancel/invoice.
- `admin.service.ts`: large admin API wrapper under `/api/admin`.
- `profile.service.ts`: `/api/auth/profile/` get/put.
- `contact.service.ts`: contact submit + FAQ.
- `payment.service.ts`: currently mock client-side simulator (not real gateway integration).

### 7.5 UI / UX and Internationalization

- UI system in `src/components/ui/*` with theme tokens in `theme.ts`.
- Reanimated wrappers in `Animated.tsx`.
- i18n locales: `en`, `ar`, `ur`; RTL support integrated.

---

## 8) Shared Package Audit (`shared/`)

Discovered package layout:

- `types/`
- `services/` (platform-agnostic API client + service functions)
- `store/` (auth and booking store factories, storage adapter interface)
- `validators/` (zod)
- `utils/`
- `constants/`
- `websocket/`

Key architecture point:

- Shared API client is configured by app using:
  - `setApiBaseUrl()`
  - `setTokenGetter()`
- This keeps shared code platform-neutral.

---

## 9) Docker / Infra / CI Audit

### 9.1 Compose and Containers

- `docker-compose.yml`:
  - services: db, redis, web, celery, celery-beat, nginx
  - health checks for db/redis/web
  - web command runs migrate + collectstatic + gunicorn
- `docker-compose.dev.yml`:
  - bind mounts backend for hot-reload
  - runserver in dev
- `docker-compose.prod.yml`:
  - production-oriented image usage/env source
- `backend/Dockerfile`:
  - multi-stage build
  - non-root user runtime
  - healthcheck and entrypoint
- `docker/db/Dockerfile`:
  - postgres base + optional init SQL

### 9.2 CI/CD

- `.github/workflows/backend-test.yml`: postgres+redis service containers, migrations, pytest.
- `.github/workflows/deploy-staging.yml`: deploy on `develop`.
- `.github/workflows/deploy-production.yml`: deploy on `main`.

---

## 10) Environment and Secrets Audit

### 10.1 Backend env templates

- Root `.env.example` includes:
  - Django, Postgres, Redis/Celery, CORS/CSRF, frontend URLs, email, locks, payments, monitoring, staff seed creds.

### 10.2 Mobile env templates

- `mobile/.env.example` includes:
  - API URL, WS URL, app scheme, branding values, optional sentry/firebase keys.

### 10.3 Security Observations

- Templates still include default-like example credentials (expected for templates but should be rotated in real envs).
- Ensure real `.env` remains uncommitted and managed via secret stores in production pipelines.

---

## 11) Scripts and Operational Tooling

- Root:
  - `push-to-github.bat` stages/commits/pushes with very broad scope message.
- Mobile scripts:
  - `scripts/start-web.js`
  - `scripts/build-web-tailwind.js`
- Backend:
  - `entrypoint.sh`, `wait-for-it.sh`
  - management command `create_staff_user`

---

## 12) Practical Findings Summary

### Strengths

- Strong modularization across backend apps.
- Good async architecture (Celery + Channels + event signaling).
- Mobile routing and auth guard separation is clear.
- Existing documentation coverage is already extensive.
- Multiple environment profiles and deployment workflows are present.

### High-Priority Improvements

- Standardize API response contract across all endpoints to reduce client-side branching.
- Add/enforce unique email at DB level after cleanup/migration strategy.
- Replace mock mobile payment service with backend-integrated real flow in production builds.
- Revisit CSRF cookie exposure tradeoff (`CSRF_COOKIE_HTTPONLY=False`) and document rationale.

### Medium-Priority Improvements

- Add generated machine-readable API schema (OpenAPI) and keep docs in sync from code.
- Add endpoint-level threat notes (rate limits, roles, side-effects) in one security runbook.
- Add automated lint/type/test gates for mobile and shared in CI to match backend test pipeline maturity.

---

## 13) Source Files Cross-Checked in this Audit

Representative critical files verified directly:

- Backend config:
  - `backend/config/settings.py`
  - `backend/config/urls.py`
  - `backend/config/asgi.py`
  - `backend/config/routing.py`
  - `backend/config/middleware.py`
  - `backend/config/security_middleware.py`
  - `backend/config/request_id_middleware.py`
  - `backend/config/logging_middleware.py`
  - `backend/config/views.py`
- Backend app core:
  - `backend/apps/accounts/{models.py,serializers.py,views.py,backends.py,throttling.py,utils.py,permissions.py}`
  - `backend/apps/rooms/{models.py,serializers.py,views.py,permissions.py,urls.py}`
  - `backend/apps/bookings/{models.py,serializers.py,views.py,permissions.py,signals_ws.py,consumers.py,urls.py}`
  - `backend/apps/payments/{models.py,serializers.py,views.py,payment_service.py,urls.py}`
  - `backend/apps/door_locks/{views.py,permissions.py,urls.py}`
  - `backend/apps/maintenance/{models.py,serializers.py,views.py,urls.py}`
  - `backend/apps/admin/{urls.py,views.py,permissions.py}`
  - `backend/apps/contact/{models.py,views.py,urls.py,faq_urls.py}`
  - `backend/apps/emails/tasks.py`
- Mobile core:
  - `mobile/index.js`
  - `mobile/app/_layout.tsx`
  - `mobile/src/navigation/AppNavigator.tsx`
  - `mobile/src/navigation/{types.ts,LinkingConfig.ts}`
  - `mobile/src/services/{api.ts,auth.service.ts,rooms.service.ts,bookings.service.ts,admin.service.ts,profile.service.ts,contact.service.ts,payment.service.ts}`
  - `mobile/src/store/authStore.ts`
- Infra and env:
  - `docker-compose.yml`
  - `docker-compose.dev.yml`
  - `docker-compose.prod.yml`
  - `backend/Dockerfile`
  - `docker/db/Dockerfile`
  - `.env.example`
  - `mobile/.env.example`
  - `.github/workflows/{backend-test.yml,deploy-staging.yml,deploy-production.yml}`
  - `push-to-github.bat`

---

## 14) Recommended Next Deliverable (Optional)

If you want, next I can generate a second companion doc:

- `docs/PRODUCTION_HARDENING_CHECKLIST_2026-02-24.md`

with concrete step-by-step tasks for:

- API contract standardization plan
- auth/email dedup migration
- CSRF/CORS hardening
- webhook hardening policy
- CI expansion for mobile/shared
- release checklist (backend + mobile + infra)

