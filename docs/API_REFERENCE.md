# API Reference — Skyline Tours Room Booking

REST API endpoints. Base URL: **`/api`** (e.g. `http://localhost:8000/api`).

**Authentication:** Most endpoints require `Authorization: Bearer <access_token>` (JWT). Exceptions: register, login, token/refresh, payment webhook.

---

## 1. Auth — `/api/auth/`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register/` | Register new user (email, password, etc.) |
| POST | `/api/auth/login/` | Login; returns access + refresh tokens |
| POST | `/api/auth/token/refresh/` | Refresh access token (body: `refresh`) |
| GET | `/api/auth/me/` | Current user profile (authenticated) |
| POST | `/api/auth/verify-email/` | Verify email with token |
| POST | `/api/auth/password-reset/` | Request password reset email |
| POST | `/api/auth/password-reset/confirm/` | Confirm reset with token + new password |

---

## 2. Rooms — `/api/rooms/`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/rooms/` | List rooms (filter, search, ordering; query: `check_in_date`, `check_out_date`, etc.) |
| GET | `/api/rooms/availability-check/` | Check availability (query params: room or dates) |
| GET | `/api/rooms/<uuid>/` | Retrieve single room by UUID |
| GET | `/api/rooms/types/` | List room types |
| GET | `/api/rooms/types/<id>/` | Retrieve room type |
| GET | `/api/rooms/amenities/` | List amenities |
| GET | `/api/rooms/amenities/<id>/` | Retrieve amenity |

---

## 3. Reservations (guest API) — `/api/reservations/`

Mounted from `apps.bookings.urls`. Primary model is **Reservation** (legacy code name `Booking` in places).

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/reservations/create/` | Create reservation (see view `create_reservation`) |
| GET | `/api/reservations/` | List current user’s reservations (DRF router) |
| POST | `/api/reservations/` | Create via viewset where supported |
| GET/PATCH/PUT/DELETE | `/api/reservations/<pk>/` | Retrieve / update reservation by **integer** `pk` |
| POST | `/api/reservations/<pk>/cancel/` | Cancel reservation |
| GET | `/api/reservations/<pk>/invoice/` | Invoice summary |
| GET/POST | `/api/reservations/holds/` | List / create holds |
| GET/PUT/PATCH/DELETE | `/api/reservations/holds/<pk>/` | Hold detail |
| GET/POST | `/api/reservations/reviews/` | List / create reviews |
| GET/PUT/PATCH/DELETE | `/api/reservations/reviews/<pk>/` | Review detail |

---

## 3b. Booking.com integrations (service auth)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/integrations/booking-com/ingest/` | Scraper JSON ingest (`Authorization: Bearer` = `BOOKING_COM_INGEST_SECRET`) |
| GET | `/api/integrations/booking-com/report/` | Latest formatted scraper report JSON from disk (`BOOKING_COM_SCRAPER_REPORT_PATH`) |

---

## 4. Door locks — `/api/locks/`

Uses **lock** integer `pk` (`DoorLock.id`) in path. **List** is lock-admin only; unlock/status/etc. require `user_can_access_lock`. **CardLock** ingest: `POST /api/integrations/cardlock/events/`.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/locks/<pk>/unlock/` | Unlock |
| POST | `/api/locks/<pk>/lock/` | Lock |
| GET | `/api/locks/<pk>/status/` | Lock status (battery, firmware, etc.) |
| POST | `/api/locks/<pk>/card/` | Register card (lock admin) |
| POST | `/api/locks/<pk>/card/remove/` | Deactivate card (body: `card_id`; lock admin) |
| GET | `/api/locks/<pk>/access_logs/` | Access logs for that lock |
| POST | `/api/locks/<pk>/generate-code/` | Temporary access code |

---

## 5. Payments & transactions — `/api/transactions/`

Mounted from `apps.payments.urls` (not `/api/payments/`).

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/transactions/create/` | Record completed **ledger** payment (not gateway redirect) |
| GET | `/api/transactions/payments/` | List gateway payments (current user) |
| GET | `/api/transactions/payments/<uuid>/` | Payment detail (`Payment.uuid`) |
| POST | `/api/transactions/payments/create/` | Initiate gateway payment (`reservation_id`, optional `callback_url`, `payment_method`) |
| POST | `/api/transactions/payments/<uuid>/verify/` | Verify with gateway |
| POST | `/api/transactions/payments/<uuid>/refund/` | Refund (optional `amount`) |
| GET | `/api/transactions/logs/` | Transaction log list |
| GET | `/api/transactions/types/` | Transaction types |
| GET | `/api/transactions/sources/` | Transaction sources |
| POST | `/api/transactions/webhook/` | **Gateway webhook** (AllowAny where configured) |

---

## 6. Maintenance — `/api/maintenance/`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/maintenance/` | List maintenance schedules |
| POST | `/api/maintenance/` | Create schedule (scheduled_by set from request user) |
| GET | `/api/maintenance/<pk>/` | Retrieve by integer id |
| PUT/PATCH | `/api/maintenance/<pk>/` | Update schedule |
| DELETE | `/api/maintenance/<pk>/` | Delete schedule |
| POST | `/api/maintenance/<pk>/start/` | Set status to in_progress |
| POST | `/api/maintenance/<pk>/complete/` | Set status to completed |
| POST | `/api/maintenance/<pk>/cancel/` | Set status to cancelled |

---

## 7. Admin

- **Django Admin:** `/admin/` — login with superuser; manage all models (users, rooms, bookings, payments, maintenance, locks, etc.).

---

## 9. Contact & FAQs

| Prefix | Description |
|--------|-------------|
| `/api/contact/` | Public contact |
| `/api/faqs/` | FAQs |

---

## 10. Pagination and filtering

- **DRF:** PageNumberPagination (default page size 20); override in settings or per-viewset.
- **Rooms:** django-filter for room list (e.g. `check_in_date`, `check_out_date`, status, room type); search and ordering via DRF.

Response format is standard DRF (JSON). List endpoints return paginated results with `count`, `next`, `previous`. For request/response schemas and error formats, see the serializers in each app and DRF’s default error response shape.
