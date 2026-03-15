# Docker Hub — Skyline Tours Room Booking

Guide to build images for **Django backend**, **PostgreSQL**, **Celery**, and **Celery Beat**, push them to Docker Hub under **sainsuresh**, and deploy with a single command.

---

## Images

| Image | Description | Base |
|-------|-------------|------|
| **sainsuresh/skyline-backend** | Django + Gunicorn, static files, health check | python:3.11-slim |
| **sainsuresh/skyline-db** | PostgreSQL 15, pre-configured DB/user | postgres:15-alpine |
| **sainsuresh/skyline-celery** | Celery worker (same code as backend) | python:3.11-slim |
| **sainsuresh/skyline-celery-beat** | Celery Beat (same code as backend) | python:3.11-slim |

*Celery and Celery Beat use the **same image** as the backend (`sainsuresh/skyline-backend`), run with different commands.*

---

## 1. Prerequisites

- Docker installed (Docker Desktop on Windows, or Docker Engine on Linux/Mac).
- Docker Hub account: **sainsuresh** (log in with `docker login`).

---

## 2. Build images locally

From the **project root** (`skyline_booking/`):

**Backend (used for web, celery, celery-beat):**

```bash
docker build -t sainsuresh/skyline-backend:latest ./backend
```

**Database:**

```bash
docker build -t sainsuresh/skyline-db:latest ./docker/db
```

**Tag same backend image for Celery and Beat (optional, for clarity):**

```bash
docker tag sainsuresh/skyline-backend:latest sainsuresh/skyline-celery:latest
docker tag sainsuresh/skyline-backend:latest sainsuresh/skyline-celery-beat:latest
```

---

## 3. Push to Docker Hub

```bash
docker login
docker push sainsuresh/skyline-backend:latest
docker push sainsuresh/skyline-db:latest
docker push sainsuresh/skyline-celery:latest
docker push sainsuresh/skyline-celery-beat:latest
```

*(If you didn’t tag celery/beat, push only backend and db; Compose can use the backend image for celery/beat with a different command.)*

---

## 4. Deploy with a single command

Use a Compose file that uses the Hub images (no local build). Create **docker-compose.hub.yml** (or use the one below) and run:

```bash
# Copy env and set secrets
copy .env.example .env
# Edit .env: DJANGO_SECRET_KEY, POSTGRES_PASSWORD, etc.

# Pull and run
docker compose -f docker-compose.hub.yml pull
docker compose -f docker-compose.hub.yml up -d
```

**First-time: migrate and static**

```bash
docker compose -f docker-compose.hub.yml exec web python manage.py migrate --noinput
docker compose -f docker-compose.hub.yml exec web python manage.py collectstatic --noinput
```

---

## 5. docker-compose.hub.yml (use Hub images)

Save this as **docker-compose.hub.yml** in the project root:

```yaml
# Skyline Tours - Deploy from Docker Hub (sainsuresh/*)
# Usage: docker compose -f docker-compose.hub.yml up -d

services:
  db:
    image: sainsuresh/skyline-db:latest
    environment:
      POSTGRES_DB: ${POSTGRES_DB:-skyline_booking}
      POSTGRES_USER: ${POSTGRES_USER:-postgres}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD in .env}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-postgres}"]
      interval: 5s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 5
    restart: unless-stopped

  web:
    image: sainsuresh/skyline-backend:latest
    command: >
      sh -c "python manage.py migrate --noinput &&
             python manage.py collectstatic --noinput --clear &&
             exec gunicorn config.wsgi:application --bind 0.0.0.0:8000
             --workers 4 --threads 2 --timeout 120 --access-logfile - --error-logfile -"
    env_file: .env
    environment:
      POSTGRES_HOST: db
      REDIS_URL: redis://redis:6379/0
      CELERY_BROKER_URL: redis://redis:6379/1
      CELERY_RESULT_BACKEND: redis://redis:6379/2
    volumes:
      - backend_static:/app/staticfiles
      - backend_media:/app/media
    depends_on:
      db: { condition: service_healthy }
      redis: { condition: service_healthy }
    ports:
      - "8000:8000"
    restart: unless-stopped

  celery:
    image: sainsuresh/skyline-backend:latest
    command: celery -A config worker -l info
    env_file: .env
    environment:
      POSTGRES_HOST: db
      REDIS_URL: redis://redis:6379/0
      CELERY_BROKER_URL: redis://redis:6379/1
      CELERY_RESULT_BACKEND: redis://redis:6379/2
    volumes:
      - backend_media:/app/media
    depends_on:
      - web
      - redis
    restart: unless-stopped

  celery-beat:
    image: sainsuresh/skyline-backend:latest
    command: celery -A config beat -l info --scheduler django_celery_beat.schedulers:DatabaseScheduler
    env_file: .env
    environment:
      POSTGRES_HOST: db
      CELERY_BROKER_URL: redis://redis:6379/1
      CELERY_RESULT_BACKEND: redis://redis:6379/2
    depends_on:
      - web
      - redis
    restart: unless-stopped

volumes:
  postgres_data:
  redis_data:
  backend_static:
  backend_media:
```

---

## 6. Windows (PowerShell)

Same steps; use `copy` instead of `cp`:

```powershell
cd "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking"
copy .env.example .env
# Edit .env in your editor

docker build -t sainsuresh/skyline-backend:latest ./backend
docker build -t sainsuresh/skyline-db:latest ./docker/db
docker push sainsuresh/skyline-backend:latest
docker push sainsuresh/skyline-db:latest

docker compose -f docker-compose.hub.yml pull
docker compose -f docker-compose.hub.yml up -d
docker compose -f docker-compose.hub.yml exec web python manage.py migrate --noinput
docker compose -f docker-compose.hub.yml exec web python manage.py collectstatic --noinput
```

---

## 7. Backend Dockerfile details

- **Multi-stage:** builder (deps) + runtime (slim).
- **Base:** python:3.11-slim.
- **Env:** PYTHONDONTWRITEBYTECODE=1, PYTHONUNBUFFERED=1, PIP_NO_CACHE_DIR=1.
- **System packages:** build-essential, libpq-dev (builder); libpq5, curl, netcat-openbsd (runtime).
- **User:** non-root `appuser`.
- **Health check:** GET /api/health/ every 30s, timeout 10s, 3 retries.
- **Startup:** entrypoint runs **wait-for-it.sh** (wait for PostgreSQL, 60s), then Gunicorn with 4 workers on 0.0.0.0:8000.

---

See also: [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).
