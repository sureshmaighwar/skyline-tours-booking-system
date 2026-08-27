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

## API (prefix: `/api/reservations/`)

Mounted in root URLconf as `api/reservations/`. Detail routes use integer **`pk`** (reservation id).

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `` | List current user's reservations |
| POST | `` | Create reservation (sends confirmation email via Celery) |
| POST | `create/` | Quick-create (`create_reservation`) |
| GET | `<pk>/` | Retrieve reservation |
| PATCH | `<pk>/` | Partial update (staff rules) |
| POST | `<pk>/cancel/` | Cancel reservation |
| GET | `<pk>/invoice/` | Invoice summary |
| GET | `holds/` | List user's holds |
| POST | `holds/` | Create hold (schedules Celery expiry) |
| GET/POST/etc. | `holds/<pk>/` | CRUD hold |
| GET | `reviews/` | List reviews |
| POST | `reviews/` | Create review (`reservation_id` in body) |
| GET/PUT/PATCH/DELETE | `reviews/<pk>/` | CRUD review |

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
