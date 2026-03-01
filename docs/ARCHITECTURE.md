# Architecture — Skyline Tours Room Booking

High-level system design, data flow, and app responsibilities.

---

## 1. System overview

The **Skyline Tours Room Booking System** is a full-stack application:

- **Backend:** Django 5.x REST API (PostgreSQL, Redis, Celery).
- **Client:** React Native + Expo mobile app (consumes the API); optional shared package for types/utils.
- **Infrastructure:** Docker Compose for db, redis, backend, celery.

```
┌──────────────────┐     HTTP/JSON      ┌─────────────────┐     ┌──────────────┐
│  React Native    │ ◄────────────────► │  Django (DRF)   │ ◄─► │  PostgreSQL  │
│  (Expo) Mobile   │                    │  config + apps  │     │  (primary)   │
└──────────────────┘                    └────────┬────────┘     └──────────────┘
         │                                        │
         │ (optional)                             ├──────────────────► Redis
         ▼                                        │                   (cache, Celery broker,
┌──────────────────┐                              │                    Channel layer)
│  shared/         │                              │
│  types, utils    │                              └──────────────────► Celery workers
└──────────────────┘                                                       (tasks, beat)
```

- **Authentication:** JWT (access + refresh) and optional session; custom `User` model with email-based login.
- **Authorization:** Per-view/per-viewset; most API endpoints require `IsAuthenticated`. Webhook (payments) is `AllowAny` with CSRF exempt.

---

## 2. Backend apps and responsibilities

| App | Responsibility | Key models | External integration |
|-----|----------------|------------|------------------------|
| **accounts** | User registration, login, JWT, email verification, password reset | User, EmailVerificationToken, PasswordResetToken | Email (SMTP) |
| **rooms** | Room types, amenities, room catalog, availability by date range | RoomType, Amenity, Room | — |
| **bookings** | Reservations, temporary holds, reviews | Booking, BookingHold, Review | — |
| **door_locks** | Smart lock control (unlock/lock/status), card registration, access logs | DoorLock, AccessLog | MQTT / HTTP lock hardware; Redis cache |
| **payments** | Payment records, gateway integration, refunds, webhooks | Payment | Skyline payment gateway (HTTP API); Celery for timeout & reminders |
| **maintenance** | Room maintenance scheduling (cleaning, repair, inspection) | MaintenanceSchedule | — |

**Dependencies between apps:**

- **bookings** depends on **rooms** (Room) and **accounts** (User).
- **payments** depends on **bookings** (Booking).
- **door_locks** depends on **rooms** (Room) and **accounts** (User).
- **maintenance** depends on **rooms** (Room) and **accounts** (User).

---

## 3. Data flow (typical)

1. **User signs up / logs in** → `accounts`: JWT issued; frontend stores tokens and sends `Authorization: Bearer <access>`.
2. **Browse rooms / check availability** → `rooms`: list/filter rooms; availability-check uses booking overlap logic.
3. **Create hold (optional)** → `bookings`: BookingHold created; Celery task schedules release after 10 minutes.
4. **Create booking** → `bookings`: Booking created; confirmation email task queued.
5. **Pay for booking** → `payments`: create_payment with gateway; user redirected to gateway; webhook confirms success and updates Payment + Booking.payment_status.
6. **Door access** → `door_locks`: unlock/lock/status by room; LockService talks to hardware (MQTT/HTTP); AccessLog records events.
7. **Maintenance** → `maintenance`: staff creates MaintenanceSchedule; start/complete/cancel actions update status.

---

## 4. Tech stack (backend)

| Component | Technology |
|-----------|------------|
| Framework | Django 5.x |
| API | Django REST Framework |
| Auth | djangorestframework-simplejwt, custom EmailAuthBackend |
| Database | PostgreSQL (psycopg2) |
| Cache / broker / channels | Redis (django-redis, Celery, channels-redis) |
| Task queue | Celery (Redis broker), django-celery-beat, django-celery-results |
| Real-time | Django Channels (ASGI) |
| CORS | django-cors-headers |
| Env | python-dotenv (loads `.env` from project root) |

---

## 5. Tech stack (mobile & shared)

| Component | Technology |
|-----------|------------|
| UI | React Native |
| Framework | Expo (SDK ~50) |
| Language | TypeScript |
| Routing | Expo Router (file-based in `app/`) |
| Styling | NativeWind (Tailwind for RN), React Native Paper |
| HTTP client | Axios (mobile `src/services/api.ts`) |
| State | Zustand |
| Validation | Zod |
| Secure storage | Expo Secure Store |
| Shared code | `shared/` (types, constants, utils, etc.) — consumed via `@shared/*` |

---

## 6. Celery tasks and scheduling

| Task | App | Schedule (Beat) | Purpose |
|------|-----|-----------------|---------|
| release_expired_holds | bookings | Every 1 min | Deactivate expired BookingHolds |
| send_booking_reminder_emails | bookings | Daily | Remind guests 24h before check-in |
| handle_payment_timeout | payments | Every 5 min | Mark old pending payments as failed |
| send_payment_reminder_emails | payments | Daily | Remind unpaid bookings (check-in within 3 days) |

Refund processing is triggered on-demand (API or admin); optional async wrapper: `process_refund_task`.

---

## 7. Security considerations

- **Secrets:** Django secret, DB password, Redis URL, payment gateway API key, lock encryption key — from environment (`.env`), not hardcoded.
- **CORS:** Allowed origins from `CORS_ALLOWED_ORIGINS` (e.g. frontend URL).
- **Payments webhook:** No CSRF (external gateway); validate payload and idempotency as needed.
- **Door locks:** Card IDs and access codes stored encrypted (AES-256-GCM) via `door_locks.encryption`.

---

## 8. Documentation map

- **Project root:** [README.md](../README.md).
- **docs/:** [README.md](README.md) (index), [FILE_STRUCTURE.md](FILE_STRUCTURE.md), [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md), [DOCUMENTATION_MAP.md](DOCUMENTATION_MAP.md), [API_REFERENCE.md](API_REFERENCE.md), [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md), [DATABASE_SETUP.md](DATABASE_SETUP.md), [MOBILE_ARCHITECTURE.md](MOBILE_ARCHITECTURE.md), [MOBILE_MIGRATION_GUIDE.md](MOBILE_MIGRATION_GUIDE.md), [CODE_SHARING_GUIDE.md](CODE_SHARING_GUIDE.md), this file; [editor/README.md](editor/README.md) for editor-related exports.
- **backend/:** [backend/README.md](../backend/README.md); [backend/apps/README.md](../backend/apps/README.md); [backend/docs/](../backend/docs/) (Thunder Client, Redis, staff, testing, security, email, WebSocket); each app: `backend/apps/<app>/README.md`.
- **mobile/:** [mobile/README.md](../mobile/README.md), [mobile/QUICK_START.md](../mobile/QUICK_START.md).
- **shared/:** [shared/README.md](../shared/README.md).
