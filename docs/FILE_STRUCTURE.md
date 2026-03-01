# File Structure — Skyline Tours Room Booking

Complete file and folder layout. All paths are relative to **`skyline_booking/`** (project root).

---

## Project root

```
skyline_booking/
├── .env                    # Environment variables (not in git; copy from .env.example)
├── .env.example            # Template for .env (Django, Postgres, Redis, CORS, etc.)
├── docker-compose.yml      # Services: db (Postgres), redis, backend, celery
├── README.md               # Project overview, quick start, tech summary
├── docs/                   # Central documentation
│   ├── README.md           # Docs index
│   ├── DOCUMENTATION_MAP.md
│   ├── FILE_STRUCTURE.md   # This file
│   ├── PROJECT_OVERVIEW.md # Module-by-module analysis
│   ├── ARCHITECTURE.md     # System design and app responsibilities
│   ├── API_REFERENCE.md    # REST API endpoints
│   ├── INSTALLATION_GUIDE.md
│   ├── DATABASE_SETUP.md
│   ├── MOBILE_ARCHITECTURE.md
│   ├── MOBILE_MIGRATION_GUIDE.md
│   ├── CODE_SHARING_GUIDE.md
│   └── editor/             # Editor/Cursor-related exports (optional)
│       └── README.md
├── backend/                # Django 5.x API
├── mobile/                 # React Native + Expo app
└── shared/                 # Shared code (types, services, hooks, store, utils, validators, constants)
```

---

## Backend (`backend/`)

```
backend/
├── manage.py               # Django CLI entry
├── requirements.txt        # Python dependencies
├── Dockerfile              # Container image for Django (runserver on 8000)
├── README.md               # Backend-specific docs (apps, commands, env)
│
├── config/                 # Django project config
│   ├── __init__.py
│   ├── settings.py        # All settings (DB, Redis, Celery, CORS, JWT, apps)
│   ├── urls.py            # Root URL config (admin, api/*)
│   ├── wsgi.py
│   ├── asgi.py            # Channels / WebSockets
│   └── celery.py          # Celery app, autodiscover tasks
│
├── apps/
│   ├── accounts/           # Auth & users
│   ├── rooms/              # Room catalog & availability
│   ├── bookings/           # Reservations, holds, reviews
│   ├── door_locks/         # Smart lock control & access logs
│   ├── payments/           # Payments & gateway integration
│   └── maintenance/        # Room maintenance schedules
│
├── templates/              # Django templates (if used)
├── static/                 # Static files (if used)
└── media/                  # Uploaded media (if used)
```

Each app under `apps/` contains: `models.py`, `views.py`, `urls.py`, `serializers.py` (where applicable), `admin.py`, `migrations/`, and app-specific modules (e.g. `payment_service.py`, `lock_service.py`, `tasks.py`). See [ARCHITECTURE.md](ARCHITECTURE.md) for app responsibilities.

---

## Mobile (`mobile/`)

```
mobile/
├── app/                    # Expo Router (file-based routing)
│   ├── _layout.tsx         # Root layout
│   ├── index.tsx           # Entry redirect
│   ├── (auth)/             # login.tsx, register.tsx
│   ├── (rooms)/            # index.tsx, [id].tsx
│   ├── (booking)/          # checkout.tsx, confirmation.tsx
│   └── (account)/          # profile.tsx, bookings.tsx
├── src/
│   ├── components/
│   ├── navigation/
│   ├── services/           # api.ts (getApiUrl)
│   ├── store/
│   ├── types/
│   └── utils/
├── assets/
│   ├── images/
│   └── fonts/
├── app.json                # Expo config (name, slug, scheme, android/ios bundle ids)
├── package.json
├── tsconfig.json           # Path aliases: @/*, @shared/*
├── babel.config.js         # module-resolver for shared
├── tailwind.config.js      # NativeWind
└── .env.example            # EXPO_PUBLIC_API_URL, EXPO_PUBLIC_WS_URL
```

---

## Shared (`shared/`)

```
shared/
├── types/                  # Shared TypeScript types (e.g. ApiUser)
├── services/
├── hooks/
├── store/
├── utils/
├── validators/
├── constants/
├── package.json
└── tsconfig.json
```

---

## URL mount points (from `config/urls.py`)

| Prefix | App | Purpose |
|--------|-----|---------|
| `/admin/` | Django admin | Admin site |
| `/api/auth/` | accounts | Register, login, token refresh, me, verify-email, password-reset |
| `/api/rooms/` | rooms | Types, amenities, rooms, availability-check |
| `/api/bookings/` | bookings | Bookings, holds, reviews |
| `/api/locks/`, `/api/door-locks/` | door_locks | Lock control and access logs (by room uuid) |
| `/api/payments/` | payments | Payments list/create/verify/refund, webhook |
| `/api/maintenance/` | maintenance | Maintenance schedules CRUD |

See [API_REFERENCE.md](API_REFERENCE.md) for full endpoint details.
