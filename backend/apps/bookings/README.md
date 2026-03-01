# Bookings app

Reservations, temporary holds, and guest reviews.

---

## Models

| Model | Description |
|-------|-------------|
| **Booking** | `uuid`, `user` (FK, SET_NULL), `room` (FK, RESTRICT), `check_in_date`, `check_out_date`, `total_price`, `payment_status` (PaymentStatus), `booking_status` (BookingStatus), `guest_count`, `special_requests`, `external_gateway_ref`, `booking_reference` (unique, auto-generated e.g. SKY-YYYYMMDD-XXXX), timestamps. |
| **BookingHold** | `room`, `user`, `expires_at`, `is_active`; 10-minute hold with Celery expiry. |
| **Review** | OneToOne `booking`; `rating` (1–5), `comment`, `verified`. |

**PaymentStatus:** pending, paid, refunded. **BookingStatus:** confirmed, cancelled, completed.

---

## API (prefix: `/api/bookings/`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `` | List current user's bookings |
| POST | `` | Create booking (sends confirmation email via Celery) |
| GET | `<uuid>/` | Retrieve booking |
| PATCH | `<uuid>/` | Partial update |
| POST | `<uuid>/cancel/` | Cancel booking |
| GET | `holds/` | List user's holds |
| POST | `holds/` | Create hold (schedules Celery expiry) |
| GET/POST/etc. | `holds/<id>/` | CRUD hold |
| GET | `reviews/` | List reviews (user's bookings) |
| POST | `reviews/` | Create review |
| GET/PUT/PATCH/DELETE | `reviews/<id>/` | CRUD review |

---

## Celery tasks

- **release_expired_holds** — Deactivate holds past `expires_at` (Beat: every 1 min).
- **schedule_hold_expiry** — Called on hold create; schedules release after 10 min.
- **send_booking_confirmation_email** — Sent after booking create.
- **send_booking_reminder_emails** — 24h before check-in (Beat: daily).

---

## Key files

- **views.py** — BookingViewSet, BookingHoldViewSet, ReviewViewSet.
- **serializers.py** — Booking list/detail/create, hold, review.
- **tasks.py** — Hold release, confirmation and reminder emails.

Lookup: bookings use `uuid` in URLs.
