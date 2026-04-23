# Backend — Skyline Tours Room Booking

Django 5.x REST API: authentication, rooms, bookings, door locks, payments, and maintenance.

---

## Apps

| App | Purpose | Key modules |
|-----|---------|-------------|
| **accounts** | User registration, login (JWT), email verification, password reset, Google/Facebook OAuth (`auth_provider`, pipeline) | `models`, `views`, `jwt_views`, `serializers`, `backends`, `pipeline`, `utils` |
| **rooms** | Room types, amenities, room catalog, availability | `models`, `views`, `serializers`, `filters` |
| **bookings** | Reservations, holds, reviews; Celery: hold release, confirmation/reminder emails | `models`, `views`, `serializers`, `tasks` |
| **door_locks** | Lock unlock/lock/status, card register/delete, access logs | `models`, `views`, `lock_service`, `encryption` |
| **payments** | Payment records, gateway integration, refunds, webhook; Celery: timeout, reminders | `models`, `views`, `serializers`, `payment_service`, `tasks` |
| **maintenance** | Room maintenance schedules (cleaning, repair, inspection, deep_clean) | `models`, `views`, `serializers` |

Each app has a `README.md` in `apps/<app>/` with model and API details.

---

## Commands

From **`backend/`** with virtual environment activated:

| Command | Description |
|---------|-------------|
| `python manage.py migrate` | Apply migrations |
| `python manage.py runserver` | Start dev server (default port 8000) |
| `python manage.py createsuperuser` | Create admin user |
| `python manage.py check` | Validate config and apps |
| `python manage.py seed_room_platform_demo` | Optional: demo `RoomPlatform` rows (amenities, balcony) for all rooms; see `apps/bookings/management/commands/` |
| `celery -A config worker -l info` | Start Celery worker (Windows: solo pool is set automatically in `config/celery.py`) |
| `celery -A config beat -l info --scheduler django_celery_beat.schedulers:DatabaseScheduler` | Celery Beat (scheduled tasks) |
| `python manage.py sync_booking_com` | Manual Booking.com JSON ingest (`BOOKING_COM_STATE_JSON_PATH` or `--path`) |
| `python manage.py import_booking_com_xls --analyze path.xls` | Inspect column mapping for a Booking.com `.xls`/`.xlsx` export |
| `python manage.py import_booking_com_xls path.xls` | Import historical reservations from spreadsheet (see [BOOKING_COM_XLS_IMPORT.md](../docs/BOOKING_COM_XLS_IMPORT.md)) |
| `python manage.py sync_cardlock_mdb` | Manual CardLock MDB poll when `CARDLOCK_DATABASE_PATH` is set |

---

## Integrations (OTA & door locks)

- **Booking.com:** File ingest from `BOOKING_COM_STATE_JSON_PATH` (Celery task `ingest_booking_com_from_file`) or HTTP POST to the integrations view when `BOOKING_COM_INGEST_SECRET` is set. See [../docs/BOOKING_COM_AUTO_SYNC.md](../docs/BOOKING_COM_AUTO_SYNC.md).
- **CardLock:** HTTP ingest (`CARDLOCK_INGEST_SECRET`) and optional direct **MDB** read on Windows (`CARDLOCK_DATABASE_PATH`, pyodbc). See [../docs/DOOR_LOCK_AUTO_SYNC.md](../docs/DOOR_LOCK_AUTO_SYNC.md).
- **Setup scripts:** [../scripts/README.md](../scripts/README.md) · quick start [../docs/AUTO_SYNC_QUICKSTART.md](../docs/AUTO_SYNC_QUICKSTART.md).

---

## Environment

Settings are loaded from **project root** `.env` (see `config/settings.py` and `python-dotenv`). Key variables:

- **Django:** `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `ALLOWED_HOSTS`
- **Database:** `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`
- **Redis:** `REDIS_URL` (cache, Celery broker, Channels)
- **Celery:** `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND`
- **CORS / CSRF:** `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` (must include the exact Expo web origin, e.g. `http://127.0.0.1:8081` if you use that URL)
- **OAuth (mobile / token flows):** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` — register redirect URIs in each provider console as documented in `../.env.example`
- **Optional:** `PAYMENT_GATEWAY_URL`, `PAYMENT_GATEWAY_API_KEY`, `PAYMENT_CALLBACK_BASE_URL`, `LOCK_ENCRYPTION_KEY`, `MQTT_BROKER`, etc.
- **OTA / locks (see `.env.example`):** `BOOKING_COM_STATE_JSON_PATH`, `BOOKING_COM_INGEST_*`, `CARDLOCK_INGEST_SECRET`, `CARDLOCK_DATABASE_PATH`, beat intervals

Copy `../.env.example` to `../.env` and set values. See [INSTALLATION_GUIDE.md](../docs/INSTALLATION_GUIDE.md), [DATABASE_SETUP.md](../docs/DATABASE_SETUP.md), [MIGRATION_GUIDE.md](docs/MIGRATION_GUIDE.md), and [REDIS_SETUP_GUIDE.md](docs/REDIS_SETUP_GUIDE.md).

---

## URL layout

- `/admin/` — Django admin  
- `/api/auth/` — accounts  
- `/api/rooms/` — rooms  
- `/api/reservations/` — bookings (reservations API)  
- `/api/locks/` — door_locks  
- `/api/transactions/` — payments (ledger + gateway + webhook)  
- `/api/integrations/booking-com/ingest/`, `.../report/` — OTA ingest (service auth)  
- `/api/integrations/cardlock/` — CardLock ingest  
- `/api/maintenance/` — maintenance  

Full endpoint list: [docs/API_REFERENCE.md](../docs/API_REFERENCE.md).

---

## Dependencies

See `requirements.txt`. Main stack: Django 5, DRF, Simple JWT, PostgreSQL (psycopg), Redis, Celery, Channels, django-cors-headers, django-filter, python-dotenv; door_locks: cryptography, paho-mqtt; django-celery-beat, django-celery-results.
