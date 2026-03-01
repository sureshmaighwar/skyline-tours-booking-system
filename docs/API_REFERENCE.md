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

## 3. Bookings — `/api/bookings/`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/bookings/` | List current user's bookings |
| POST | `/api/bookings/` | Create booking |
| GET | `/api/bookings/<uuid>/` | Retrieve booking by UUID |
| PATCH | `/api/bookings/<uuid>/` | Partial update |
| POST | `/api/bookings/<uuid>/cancel/` | Cancel booking |
| GET | `/api/bookings/holds/` | List current user's holds |
| POST | `/api/bookings/holds/` | Create hold (Celery schedules expiry) |
| GET/POST | `/api/bookings/holds/<id>/` | Retrieve / update / delete hold |
| GET | `/api/bookings/reviews/` | List reviews (user's bookings) |
| POST | `/api/bookings/reviews/` | Create review for completed booking |
| GET/PUT/PATCH/DELETE | `/api/bookings/reviews/<id>/` | Retrieve / update / delete review |

---

## 4. Door locks — `/api/locks/` or `/api/door-locks/`

All use **room UUID** in path. Authenticated.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/locks/<uuid:room_id>/unlock/` | Unlock room |
| POST | `/api/locks/<uuid:room_id>/lock/` | Lock room |
| GET | `/api/locks/<uuid:room_id>/status/` | Lock status (battery, firmware, etc.) |
| POST | `/api/locks/<uuid:room_id>/card/` | Register card (body: card_id, etc.) |
| DELETE | `/api/locks/<uuid:room_id>/card/<card_id>/` | Delete card |
| GET | `/api/locks/<uuid:room_id>/access-logs/` | Access logs for that lock |

---

## 5. Payments — `/api/payments/`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/payments/` | List current user's payments (via their bookings) |
| GET | `/api/payments/<uuid>/` | Retrieve payment by UUID |
| POST | `/api/payments/create/` | Initiate payment (body: `booking_uuid`, optional `callback_url`, `payment_method`) |
| POST | `/api/payments/<uuid>/verify/` | Verify payment with gateway |
| POST | `/api/payments/<uuid>/refund/` | Refund (body: optional `amount`) |
| POST | `/api/payments/webhook/` | **Gateway webhook** (AllowAny, CSRF exempt; body: e.g. `transaction_id`, `status`) |

---

## 6. Maintenance — `/api/maintenance/`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/maintenance/` | List maintenance schedules |
| POST | `/api/maintenance/` | Create schedule (scheduled_by set from request user) |
| GET | `/api/maintenance/<uuid>/` | Retrieve by UUID |
| PUT/PATCH | `/api/maintenance/<uuid>/` | Update schedule |
| DELETE | `/api/maintenance/<uuid>/` | Delete schedule |
| POST | `/api/maintenance/<uuid>/start/` | Set status to in_progress |
| POST | `/api/maintenance/<uuid>/complete/` | Set status to completed |
| POST | `/api/maintenance/<uuid>/cancel/` | Set status to cancelled |

---

## 7. Admin

- **Django Admin:** `/admin/` — login with superuser; manage all models (users, rooms, bookings, payments, maintenance, locks, etc.).

---

## 8. Pagination and filtering

- **DRF:** PageNumberPagination (default page size 20); override in settings or per-viewset.
- **Rooms:** django-filter for room list (e.g. `check_in_date`, `check_out_date`, status, room type); search and ordering via DRF.

Response format is standard DRF (JSON). List endpoints return paginated results with `count`, `next`, `previous`. For request/response schemas and error formats, see the serializers in each app and DRF’s default error response shape.
