# Backend apps — Overview

All Django applications live under `backend/apps/`. Each app has its own **README.md** in its folder with models, API, and key files.

| App | Purpose | API prefix |
|-----|---------|------------|
| [accounts](accounts/README.md) | Auth & users (register, login, JWT, verify-email, password-reset) | `/api/auth/` |
| [rooms](rooms/README.md) | Room types, amenities, room catalog, availability | `/api/rooms/` |
| [bookings](bookings/README.md) | Reservations, holds, reviews; Celery emails; **Booking.com OTA** ingest (file + HTTP) | `/api/bookings/` |
| [door_locks](door_locks/README.md) | Smart lock control, cards, access logs; **CardLock** HTTP/MDB ingest | `/api/locks/`, `/api/door-locks/` |
| [payments](payments/README.md) | Payments, gateway, refunds, webhook; Celery timeout & reminders | `/api/payments/` |
| [maintenance](maintenance/README.md) | Room maintenance schedules | `/api/maintenance/` |

**Dependencies:** bookings → rooms, accounts; payments → bookings; door_locks → rooms, accounts; maintenance → rooms, accounts.

Full API list: [docs/API_REFERENCE.md](../../docs/API_REFERENCE.md). Architecture: [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).
