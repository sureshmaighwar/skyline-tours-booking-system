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
| `celery -A config worker -l info` | Start Celery worker (Windows: add `-P solo`) |
| `celery -A config beat -l info` | Start Celery Beat (scheduled tasks) |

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

Copy `../.env.example` to `../.env` and set values. See [INSTALLATION_GUIDE.md](../docs/INSTALLATION_GUIDE.md), [DATABASE_SETUP.md](../docs/DATABASE_SETUP.md), [MIGRATION_GUIDE.md](docs/MIGRATION_GUIDE.md), and [REDIS_SETUP_GUIDE.md](docs/REDIS_SETUP_GUIDE.md).

---

## URL layout

- `/admin/` — Django admin  
- `/api/auth/` — accounts  
- `/api/rooms/` — rooms  
- `/api/bookings/` — bookings  
- `/api/locks/`, `/api/door-locks/` — door_locks  
- `/api/payments/` — payments  
- `/api/maintenance/` — maintenance  

Full endpoint list: [docs/API_REFERENCE.md](../docs/API_REFERENCE.md).

---

## Dependencies

See `requirements.txt`. Main stack: Django 5, DRF, Simple JWT, PostgreSQL (psycopg), Redis, Celery, Channels, django-cors-headers, django-filter, python-dotenv; door_locks: cryptography, paho-mqtt; django-celery-beat, django-celery-results.
