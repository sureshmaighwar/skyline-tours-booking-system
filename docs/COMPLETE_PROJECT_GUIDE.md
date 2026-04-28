# Complete Project Guide — Skyline Tours Room Booking (Stayline)

This guide documents the **entire project**: backend apps, APIs, auth, security, database, mobile app, design system, and shared code. Use it as the single reference for onboarding and development.

---

## Table of contents

1. [Project overview](#1-project-overview)
2. [Repository structure](#2-repository-structure)
3. [Backend — Django API](#3-backend--django-api)
4. [Authentication & security](#4-authentication--security)
5. [APIs reference](#5-apis-reference)
6. [Database & models](#6-database--models)
7. [Mobile app](#7-mobile-app)
8. [Design system & UI](#8-design-system--ui)
9. [Shared package](#9-shared-package)
10. [Environment & configuration](#10-environment--configuration)
11. [Related documentation](#11-related-documentation)

---

## 1. Project overview

**Skyline Tours Room Booking** (branded **Stayline** in the mobile app) is a full-stack room reservation system:

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Backend** | Django 5.x + DRF | REST API: auth, rooms, bookings, door locks, payments, maintenance, admin, contact |
| **Mobile** | React Native + Expo | Primary client (iOS, Android, Web); Expo Router, TypeScript |
| **Shared** | TypeScript package | Types, services, store, validators used by mobile (and future web) |
| **Database** | PostgreSQL | Primary data store |
| **Cache / broker** | Redis | Cache, Celery broker, Channels layer |
| **Tasks** | Celery + Beat | Expired holds, reminders, payment timeouts |

**High-level flow:** Mobile app calls Django REST API over HTTP (JWT in `Authorization`). Optional WebSockets (Channels) for real-time updates. Celery runs background tasks (emails, hold expiry, etc.).

---

## 2. Repository structure

```
Room-Booking/
├── README.md                    # GitHub repo README (start here)
├── skyline_booking/             # Main application
│   ├── backend/                 # Django API
│   │   ├── config/              # Settings, URLs, ASGI, Celery, routing (WebSockets)
│   │   ├── apps/                # Django apps (see below)
│   │   ├── manage.py
│   │   └── requirements.txt
│   ├── mobile/                  # React Native + Expo
│   │   ├── app/                 # Expo Router (file-based)
│   │   ├── src/                 # Components, services, store, i18n
│   │   └── package.json
│   ├── shared/                  # TypeScript (types, services, store, validators)
│   ├── docs/                    # All documentation (this file lives here)
│   ├── .env.example
│   └── docker-compose.yml       # db, redis, backend, celery
├── Assets/                      # Logos, images (e.g. Stayline logo)
└── Docs/                        # Optional; prefer skyline_booking/docs/
```

**Backend apps (under `backend/apps/`):**

| App | Purpose |
|-----|--------|
| **accounts** | User model, registration, login (JWT), email verification, password reset, OAuth (Google/Facebook) |
| **rooms** | Room types, amenities, room catalog, availability |
| **bookings** | Bookings, holds, reviews, cancel, invoice |
| **door_locks** | Smart lock unlock/lock/status, card registration, access logs, codes |
| **payments** | Payment creation, verification, refunds, webhooks |
| **maintenance** | Maintenance schedules (cleaning, repair, inspection) |
| **admin** | Dashboard stats, bookings/rooms/customers/employees CRUD, reports export, system health, settings |
| **contact** | Contact form submissions, FAQs |
| **core** | Validators, throttling |
| **emails** | Email backends, templates, Celery tasks (booking confirmation, receipt, reset, etc.) |

---

## 3. Backend — Django API

### 3.1 Config (`backend/config/`)

- **settings.py** — Django settings: DB (Postgres), cache (Redis), Celery, CORS, JWT, Channels, static/media, `.env` loading.
- **urls.py** — Root URL mounts:
  - `admin/` — Django admin
  - `api/health/` — Health check
  - `metrics/` — Metrics (e.g. Prometheus)
  - `api/auth/` — accounts
  - `accounts/` — django-allauth (web OAuth)
  - `api/integrations/booking-com/ingest/`, `api/integrations/booking-com/report/`, `api/integrations/cardlock/`
  - `api/rooms/`, `api/reservations/`, `api/locks/`, `api/transactions/`, `api/maintenance/`, `api/admin/`, `api/contact/`, `api/faqs/`
- **asgi.py** — ASGI app (Channels routing for WebSockets).
- **celery.py** — Celery app (broker from `CELERY_BROKER_URL`).
- **routing.py** — WebSocket URL patterns (e.g. room availability, notifications).

### 3.2 Accounts app

- **Models:** `User` (AbstractUser, email-based), `EmailVerificationToken`, `PasswordResetToken`.
- **Views:** Register, Login (JWT), Logout, Me (profile), ChangePassword, VerifyEmail, PasswordReset (request + confirm), Google/Facebook OAuth.
- **Auth:** `djangorestframework-simplejwt` (access + refresh); custom backend for email login.
- **URLs:** `/api/auth/register/`, `login/`, `logout/`, `token/refresh/`, `me/`, `profile/`, `change-password/`, `verify-email/`, `forgot-password/`, `reset-password/confirm/`, `google/`, `facebook/`.

### 3.3 Rooms app

- **Models:** `RoomType`, `Amenity`, `Room` (with room_type, amenities M2M, status, price, etc.).
- **Views:** RoomViewSet (list, retrieve, create, update, delete; filters, search, availability), RoomTypeViewSet, AmenityViewSet (read-only).
- **URLs:** `/api/rooms/`, `availability-check/`, `<uuid>/`, `types/`, `amenities/`.

### 3.4 Bookings app

- **Models:** `Booking` (user, room, dates, total_price, status, payment_status, guest_count, reference), `BookingHold`, `Review`.
- **Views:** BookingViewSet (CRUD, cancel, invoice), BookingHoldViewSet, ReviewViewSet.
- **URLs:** `/api/reservations/` (list/create), `create/`, `<int:pk>/`, `<int:pk>/cancel/`, `<int:pk>/invoice/`, `holds/`, `reviews/` (see [API_REFERENCE](API_REFERENCE.md)).
- **Tasks:** release_expired_holds, send_booking_reminder_emails.

### 3.5 Door locks app

- **Models:** `DoorLock` (room, lock_id, status, battery, etc.), `AccessLog`.
- **Views:** DoorLockViewSet (read-only), unlock/lock/status/card/access-logs/generate-code actions.
- **URLs:** `/api/locks/` (list admin-only; detail/actions use **lock** `pk`), `<pk>/unlock/`, `<pk>/lock/`, `<pk>/status/`, `<pk>/access_logs/`, `<pk>/card/`, `<pk>/card/remove/`, `<pk>/generate-code/`.
- **Security:** Card IDs and codes encrypted (AES-256-GCM) via `door_locks.encryption`.

### 3.6 Payments app

- **Models:** `Payment` (booking, amount, status, gateway_ref, etc.).
- **Views:** PaymentViewSet (list, retrieve), create_payment, verify, refund; PaymentWebhookView (POST, CSRF exempt).
- **URLs:** `/api/transactions/create/` (ledger payment), `/api/transactions/payments/`, `payments/<uuid>/`, `payments/create/`, `payments/<uuid>/verify/`, `payments/<uuid>/refund/`, `logs/`, `types/`, `sources/`, `webhook/`.
- **Tasks:** handle_payment_timeout, send_payment_reminder_emails; refund via `payment_service.process_refund`.

### 3.7 Maintenance app

- **Models:** `MaintenanceSchedule` (room, scheduled_by, type, status, start/end).
- **Views:** MaintenanceScheduleViewSet with start/complete/cancel actions.
- **URLs:** `/api/maintenance/`.

### 3.8 Admin app

- **No own models;** uses accounts, bookings, rooms, etc.
- **ViewSets:** AdminDashboardViewSet (stats, trends, occupancy, today), AdminBookingViewSet (list, retrieve, status, refund, export), AdminRoomViewSet (CRUD, status, bulk-update, maintenance), AdminCustomerViewSet, AdminEmployeeViewSet, AdminReportViewSet (revenue, occupancy, customers, export with columns), AdminSystemHealthViewSet (status, logs, metrics, alerts), AdminSettingsViewSet (get/update cache-backed settings).
- **URLs:** `/api/admin/stats/`, `bookings/`, `rooms/`, `customers/`, `employees/`, `reports/`, `system-health/`, `settings/`.
- **Permissions:** `IsAdminDashboardUser` (staff or allowed roles); `IsSuperAdmin` for role change and settings update.

### 3.9 Contact app

- **Models:** `ContactSubmission`, `FAQ`.
- **Views:** ContactSubmitView (POST), FAQListView (GET).
- **URLs:** `/api/contact/`, `/api/faqs/`.

---

## 4. Authentication & security

### 4.1 Authentication

- **JWT:** Access token (short-lived) + refresh token. Stored on mobile in Expo Secure Store (or localStorage on web).
- **Endpoints:** `POST /api/auth/login/` returns `access`, `refresh`; `POST /api/auth/token/refresh/` with body `{ "refresh": "..." }` returns new access.
- **Header:** `Authorization: Bearer <access_token>` for protected endpoints.
- **Public endpoints:** register, login, token/refresh, password-reset, verify-email, payment webhook, health, contact, FAQs (as configured).

### 4.2 Authorization

- **DRF permissions:** `IsAuthenticated` on most API views; `IsAdminUser` or custom `IsAdminDashboardUser` / `IsSuperAdmin` for admin.
- **Per-resource:** e.g. only booking owner can cancel; only admin can update room status.

### 4.3 Security practices

- **Secrets:** All from environment (`.env`); never committed.
- **CORS:** `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` for frontend origins.
- **Payments webhook:** CSRF exempt; validate payload and idempotency.
- **Door locks:** Encryption for sensitive lock data (card IDs, codes).
- **Rate limiting:** Optional throttling (e.g. `PublicRateThrottle` in core).

---

## 5. APIs reference

Base URL: `http://localhost:8000/api` (or your backend URL).

| Area | Base path | Key endpoints | Doc |
|------|-----------|---------------|-----|
| **Auth** | `/api/auth/` | register, login, token/refresh, me, verify-email, forgot-password, reset-password/confirm | [API_REFERENCE](API_REFERENCE.md) |
| **Rooms** | `/api/rooms/` | list, availability-check, \<uuid\>, types, amenities | [API_REFERENCE](API_REFERENCE.md) |
| **Reservations** | `/api/reservations/` | list, create, \<pk\>, cancel, holds, reviews, invoice | [API_REFERENCE](API_REFERENCE.md) |
| **Locks** | `/api/locks/` | \<pk\>/unlock, lock, status, card, card/remove, access_logs, generate-code | [API_REFERENCE](API_REFERENCE.md) |
| **Payments / transactions** | `/api/transactions/` | ledger `create/`, payments CRUD/actions, logs/types/sources, webhook | [API_REFERENCE](API_REFERENCE.md) |
| **Maintenance** | `/api/maintenance/` | CRUD, start, complete, cancel | [API_REFERENCE](API_REFERENCE.md) |
| **Admin** | `/api/admin/` | stats, bookings, rooms, customers, employees, reports, system-health, settings | [ADMIN_GUIDE](ADMIN_GUIDE.md) |
| **Contact** | `/api/contact/`, `/api/faqs/` | POST contact, GET FAQs | — |

Pagination: list endpoints return `count`, `next`, `previous`, `results`. Request/response shapes follow DRF serializers; errors are standard DRF format.

---

## 6. Database & models

- **Engine:** PostgreSQL (configured via `POSTGRES_*` in `.env`).
- **Migrations:** `python manage.py migrate`; per-app migrations in `apps/<app>/migrations/`.
- **Key relations:**
  - **Booking** → User, Room (FK).
  - **Payment** → Booking (FK).
  - **DoorLock** → Room (FK); **AccessLog** → DoorLock.
  - **MaintenanceSchedule** → Room, User (scheduled_by).
  - **Review** → Booking (FK).
  - **Room** → RoomType (FK), Amenities (M2M).

For full schema and setup, see [DATABASE_SETUP](DATABASE_SETUP.md).

---

## 7. Mobile app

### 7.1 Stack

- **React Native** + **Expo** (~50), **Expo Router** (file-based in `app/`), **TypeScript**.
- **UI:** NativeWind (Tailwind), React Native Paper, custom components in `src/components/ui/`.
- **State:** Zustand (auth, booking, rooms, payment, language, wishlist, etc.).
- **API:** Axios in `src/services/api.ts` (base URL, JWT from auth store).
- **i18n:** react-i18next; 12 locales (en + de, fr, es, ko, ja, zh-Hans, da, el, tr, it, ru); LTR only; persistence via AsyncStorage. See `docs/MULTILINGUAL_SETUP.md`.

### 7.2 App structure (Expo Router)

| Route group | Screens | Purpose |
|-------------|---------|---------|
| **(tabs)** | index, rooms, bookings, profile, about, contact | Main tabs (home, rooms, bookings, profile, about, contact) |
| **(auth)** | login, register, verify-email, forgot-password, reset-password, terms | Auth flows |
| **(rooms)** | index, [id] | Rooms list, room detail |
| **(booking)** | checkout, confirmation | Checkout and payment result |
| **(account)** | profile, settings, bookings, booking/[id], wishlist | Account and bookings |
| **(admin)** | index, dashboard, users, rooms, bookings, reports, system-health, settings | Admin dashboard (tabs) |

### 7.3 Services (`mobile/src/services/`)

- **api.ts** — Axios instance; base URL and token getter set from app.
- **auth.service.ts** — login, register, logout, refresh, me, verifyEmail, forgotPassword, resetPassword; token storage.
- **rooms.service.ts** — getRooms, getRoomById, getRoomTypes, getAmenities, availability check.
- **bookings.service.ts** — getBookings, getBookingById, createBooking, cancelBooking, getBookingInvoice.
- **admin.service.ts** — dashboard stats, bookings/rooms/customers/employees CRUD, reports export, system health (status, logs, metrics, alerts).
- **contact.service.ts** — submit contact, get FAQs.
- **profile.service.ts** — getProfile, updateProfile.
- **payment.service.ts** — createPayment, verifyPayment (and any gateway-specific calls).

### 7.4 State (Zustand)

- **authStore** — user, tokens, login/logout (from shared + SecureStore adapter).
- **bookingStore** — current booking flow state (from shared).
- **roomsStore** — filters, wishlist (persisted to AsyncStorage).
- **paymentStore** — payment flow state.
- **languageStore** — locale (synced with i18n).
- **uiStore** — notifications, modals (if any).

### 7.5 Design system

- **Theme:** `src/components/ui/theme.ts` — colors (primary #1e40af, secondary, accent, success, warning, error), spacing (4px grid), typography, radius, shadows, animation timings.
- **Design doc:** [mobile/src/styles/DESIGN_SYSTEM.md](../mobile/src/styles/DESIGN_SYSTEM.md) — usage guidelines for buttons, inputs, cards, modals, toasts, empty/error states.
- **Admin styles:** `src/styles/adminStyles.ts` — cards, filters, lists, alerts for admin screens.

---

## 8. Design system & UI

- **Colors:** Primary #1e40af, secondary #3b82f6, accent #ec4899, success #10b981, warning #f59e0b, error #ef4444; neutrals gray50–gray900.
- **Components:** Button (primary, secondary, outline, danger; sizes sm/md/lg), Input (min height 44px, radius 8px), Card, Modal, Toast, LoadingSpinner, SearchBar, LanguageSwitcher, etc.
- **Admin:** AdminHeader (logo, language, notifications, profile menu), adminStyles for cards and filters.
- **RTL:** Supported via I18nManager.isRTL; layout and icons mirrored where needed.
- **Accessibility:** accessibilityRole, accessibilityLabel, hitSlop, min touch target 44px.

---

## 9. Shared package

- **Location:** `skyline_booking/shared/`.
- **Contents:** TypeScript types (User, Room, Booking, Payment, etc.), services (api, auth, rooms, bookings, locks), store (authStore, bookingStore), utils (date, currency), validators (Zod: auth, booking), constants, WebSocket client.
- **Usage:** Mobile imports via `@shared/*` (Metro/babel resolve to `../shared`). API base URL and token getter set by mobile; storage adapter passed to auth store for token persistence.
- **Build:** `npm run build` in shared produces `dist/` for type declarations and JS.

See [CODE_SHARING_GUIDE](CODE_SHARING_GUIDE.md) and [shared/README.md](../shared/README.md).

---

## 10. Environment & configuration

### 10.1 Backend (`.env` in project root)

| Variable | Purpose |
|----------|---------|
| DJANGO_SECRET_KEY | Django secret |
| POSTGRES_* | Database connection |
| REDIS_URL, CELERY_BROKER_URL, CELERY_RESULT_BACKEND | Redis and Celery |
| CORS_ALLOWED_ORIGINS, CSRF_TRUSTED_ORIGINS | Allowed frontend origins |
| FRONTEND_URL, EMAIL_VERIFY_URL, PASSWORD_RESET_URL | Links in emails |
| DEFAULT_FROM_EMAIL, EMAIL_BACKEND, SENDGRID_API_KEY | Email |
| LOCK_ENCRYPTION_KEY, MQTT_*, LOCK_HTTP_BASE_URL | Door locks |
| PAYMENT_GATEWAY_*, PAYMENT_WEBHOOK_* | Payments |
| SENTRY_DSN | Error tracking |
| ADMIN_*, MANAGER_*, etc. | Pre-created staff (see create_staff_user) |

### 10.2 Mobile (`mobile/.env`)

| Variable | Purpose |
|----------|---------|
| EXPO_PUBLIC_API_URL | Backend API base (e.g. http://localhost:8000/api) |
| EXPO_PUBLIC_WS_URL | WebSocket URL (e.g. ws://localhost:8000/ws) |
| EXPO_PUBLIC_APP_SCHEME | Deep link scheme |
| EXPO_PUBLIC_SENTRY_DSN | Optional Sentry |

Copy from `.env.example`; never commit real `.env`.

---

## 11. Related documentation

| Document | Description |
|----------|-------------|
| [DOCUMENTATION_MAP](DOCUMENTATION_MAP.md) | Index of all docs |
| [ARCHITECTURE](ARCHITECTURE.md) | System design, data flow, Celery, security |
| [API_REFERENCE](API_REFERENCE.md) | REST endpoints in detail |
| [INSTALLATION_GUIDE](INSTALLATION_GUIDE.md) | Step-by-step setup |
| [DATABASE_SETUP](DATABASE_SETUP.md) | Database and migrations |
| [MOBILE_ARCHITECTURE](MOBILE_ARCHITECTURE.md) | Mobile navigation, state, API, security |
| [ADMIN_GUIDE](ADMIN_GUIDE.md) | Admin dashboard and APIs |
| [DEPLOYMENT_GUIDE](DEPLOYMENT_GUIDE.md) | Docker, Nginx, SSL, CI/CD |
| [backend/README.md](../backend/README.md) | Django commands, apps |
| [mobile/README.md](../mobile/README.md) | Expo setup, EAS build |
| [shared/README.md](../shared/README.md) | Shared package usage |

---

*Stayline / Skyline Tours Room Booking — Complete Project Guide*
