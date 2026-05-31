# Operations, Infrastructure, and CI/CD

**Language:** English  
**Scope:** Database, Redis, Celery, Docker, Docker Hub, GitHub Actions, deployment assumptions, and troubleshooting.

This document complements [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md), [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md), [DATABASE_SETUP.md](DATABASE_SETUP.md), and [DOCKER_HUB_DEPLOY.md](DOCKER_HUB_DEPLOY.md).

---

## 1. Repository layout and GitHub

### 1.1 Where Git lives

The **application Git repository** is intended to use **`skyline_booking/`** as the repository root (see root [README.md](../../README.md)). In that layout:

- `.github/workflows/` lives under **`skyline_booking/.github/workflows/`**
- Backend code is **`skyline_booking/backend/`**
- `docker compose` files are **`skyline_booking/docker-compose*.yml`**

If you instead host a **monorepo** whose root is `Room-Booking/` (parent of `skyline_booking/`), GitHub Actions will **not** see workflows inside `skyline_booking/` unless that folder is the default branch root. Options:

1. **Recommended:** Make `skyline_booking` the GitHub repository root (current design), or  
2. Copy **`.github/workflows`** to the monorepo root and change every `working-directory` to **`skyline_booking/backend`** and every deploy `cd` to **`skyline_booking`**.

### 1.2 Branches (reference)

| Branch    | Typical use |
|-----------|-------------|
| `main`    | Production releases |
| `develop` | Staging (if used) |
| `backend` | Backend-focused work; **backend tests** trigger here |

---

## 2. Stack overview

| Component | Role |
|-----------|------|
| **PostgreSQL** | Primary database for Django ORM |
| **Redis** | Cache, Channels layer (if used), **Celery broker** (DB `1`), **Celery result backend** (DB `2`), default cache/session URL often `redis://.../0` |
| **Django (Gunicorn)** | REST API, admin, static/media via Nginx in Compose |
| **Celery worker** | Async tasks (emails, payments hooks, sync jobs, etc.) |
| **Celery beat** | Periodic tasks (`django-celery-beat` database scheduler) |
| **Nginx** | Reverse proxy, TLS (when configured), static files |
| **Mobile (Expo)** | Not containerized in default Compose; built with EAS |

Environment variables are documented in **`skyline_booking/.env.example`**.

---

## 3. Database (PostgreSQL)

- **Local / Compose:** `POSTGRES_*` in `.env`; host `db` inside Docker network, `localhost` from host with published port if configured.
- **Migrations:** `python manage.py migrate` (or `docker compose exec web python manage.py migrate`).
- **Schema docs:** [backend/docs/DataBase-Schema.md](../backend/docs/DataBase-Schema.md), [DATABASE_SETUP.md](DATABASE_SETUP.md).

---

## 4. Redis

- **Docker Compose:** service `redis`, image `redis:7-alpine`, AOF enabled in base `docker-compose.yml`.
- **URLs:**  
  - `REDIS_URL` — general cache / Django cache (often `/0`)  
  - `CELERY_BROKER_URL` — typically `redis://redis:6379/1`  
  - `CELERY_RESULT_BACKEND` — typically `redis://redis:6379/2`
- **Windows without Linux containers:** [REDIS_SETUP_WINDOWS.md](REDIS_SETUP_WINDOWS.md), [backend/docs/REDIS_SETUP_GUIDE.md](../backend/docs/REDIS_SETUP_GUIDE.md).

---

## 5. Celery

- **Worker:** `celery -A config worker -l info` (see `docker-compose.yml` service `celery`).
- **Beat:** `celery -A config beat -l info --scheduler django_celery_beat.schedulers:DatabaseScheduler` (service `celery-beat`).
- **Requirement:** Redis reachable with broker/result URLs above; Django DB migrated (includes `django_celery_beat` tables if installed).

---

## 6. Docker images

### 6.1 Images in this project

| Image | Dockerfile | Purpose |
|-------|------------|---------|
| **Backend** | `backend/Dockerfile` | Python 3.11-slim, Gunicorn, health check `GET /api/health/` |
| **PostgreSQL (custom)** | `docker/db/Dockerfile` | `postgres:15-alpine` + optional `init.sql`; Hub tag e.g. `sainsuresh/skyline-db:latest` |
| **redis / nginx** | Upstream only | `redis:7-alpine`, `nginx:alpine` in Compose |

### 6.2 Build and push to Docker Hub (manual)

Full step-by-step: [DOCKER_HUB_BUILD_PUSH.md](DOCKER_HUB_BUILD_PUSH.md).

**Summary:**

```bash
cd skyline_booking
docker login
docker build -t YOUR_USER/skyline-backend:latest ./backend
docker build -t YOUR_USER/skyline-db:latest ./docker/db
docker push YOUR_USER/skyline-backend:latest
docker push YOUR_USER/skyline-db:latest
```

Replace **`YOUR_USER`** with your Docker Hub namespace. Update **`docker-compose.hub.yml`** if you change image names.

**Windows:** `build-and-push-dockerhub.cmd` (edit account name inside if needed).

### 6.3 Run from Hub

```bash
cd skyline_booking
docker compose -f docker-compose.hub.yml pull
docker compose -f docker-compose.hub.yml up -d
docker compose -f docker-compose.hub.yml exec web python manage.py migrate --noinput
docker compose -f docker-compose.hub.yml exec web python manage.py collectstatic --noinput
```

### 6.4 Automated Hub push

Optional GitHub workflow **`docker-hub-publish.yml`** (workflow_dispatch): build and push using repository secrets — see section 8.

**Note:** Pushing to Docker Hub requires **your** `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` (or password) in GitHub **Secrets**. This repository cannot push on your behalf without those secrets.

---

## 7. GitHub Actions workflows

Workflows live in **`skyline_booking/.github/workflows/`** (if `skyline_booking` is repo root).

### 7.1 `backend-test.yml`

- **Triggers:** Push / PR to `backend`, `main`, or `develop`.
- **Services:** PostgreSQL 15, Redis 7.
- **Steps:** Checkout → Python 3.11 → `pip install -r requirements.txt` → **migrate** with **`config.settings`** and **`RUNNING_TESTS=0`** (so Django uses **Postgres**, not SQLite) → **pytest** with **`config.settings_test`** and **`RUNNING_TESTS=1`**.

**Second job — `docker-hub`:** Runs after tests pass on **push** (not PR) to **`main`**, **`develop`**, or **`backend`**. Builds and pushes `skyline-backend`, `skyline-db`, and `skyline-frontend` with tags **`:branch-name`**, **`:sha-<commit>`**, and **`:latest`** only when the branch is **`main`**. Requires secrets **`DOCKERHUB_USERNAME`** and **`DOCKERHUB_TOKEN`**. To **disable** automated Hub pushes (e.g. fork without credentials), set repository variable **`ENABLE_DOCKER_HUB_PUSH`** to **`false`**. You can still push manually via **`docker-hub-publish.yml`** (workflow_dispatch).

**Common failures:**

| Symptom | Check |
|---------|--------|
| Migration errors / `no such table: reservations` | CI must migrate with **`RUNNING_TESTS=0`**; `bookings.0004_1_create_booking_core_tables_if_missing` creates core tables on empty DBs |
| Pytest DB errors | `DJANGO_SETTINGS_MODULE` for pytest must be `config.settings_test` |
| Missing deps | `requirements.txt` complete; Python version 3.11 |

**Existing database already had `0005_ota_booking_com` applied before `0004_1` existed:** Django will raise `InconsistentMigrationHistory` (you cannot `--fake` before this is fixed). From `skyline_booking/backend` run:

```bash
python manage.py repair_bookings_0004_1
python manage.py migrate
```

This inserts the missing `django_migrations` row for `0004_1` when `0005` is already applied. Safe if `0004_1` is already recorded (no-op).

### 7.2 `deploy-staging.yml` / `deploy-production.yml`

**Production (Stayline VPS — systemd/Gunicorn):**

- **Trigger:** After **Frontend tests** completes on **`main`**, a gate job confirms **Backend tests** also passed for the same commit, then SSH runs **`scripts/deploy-vps-production.sh`**. Manual: **Actions → Deploy Production → Run workflow**.
- **Mechanism:** Backup PostgreSQL → `git reset --hard origin/main` → `migrate` → `collectstatic` → restart **`stayline-gunicorn`** → `npm run web:build` → nginx reload → health check (rollback on failure).
- **Opt-out:** Set **`ENABLE_PRODUCTION_DEPLOY=false`**. See [VPS_AUTO_DEPLOY.md](VPS_AUTO_DEPLOY.md).

**Staging (Docker compose — if used):**

- **Trigger:** After **Backend tests** on **`develop`**. SSH + `docker compose` build/up (see workflow file).
- **Opt-out:** **`ENABLE_STAGING_DEPLOY=false`**.

**Required secrets (production VPS):**

| Secret | Purpose |
|--------|---------|
| `PROD_HOST` | SSH host: `staylinebooking.com` or server IP (not `server1.staylinebooking.com` — no DNS record) |
| `PROD_USER` | SSH user (e.g. `deploy`) |
| `PROD_SSH_KEY` | Private key |
| `PROD_APP_DIR` | Repo root on server (e.g. `/var/www/stayline/skyline_booking`) |
| `PROD_HEALTH_URL` | Base URL for health check (e.g. `https://staylinebooking.com`) |

**Common failures (VPS):**

| Symptom | Check |
|---------|--------|
| SSH permission denied | `deploy` user key in `authorized_keys`; `PROD_SSH_KEY` matches |
| `deploy-vps-production.sh missing` | VPS on old commit before CI script was added | Workflow auto-runs `git pull`; or manually: `cd /var/www/stayline/skyline_booking && git pull origin main` |
| `PROD_APP_DIR is not a git repo` | Wrong `PROD_APP_DIR` secret | Must be repo root, e.g. `/var/www/stayline/skyline_booking` |
| `gunicorn.sock missing` | `journalctl -u stayline-gunicorn`; `.env` and DB credentials |
| Frontend build fails | `node`/`npm` on server; disk space under `mobile/` |
| Health check fails | `ALLOWED_HOSTS`, TLS, nginx `root` → `mobile/dist` |

**Legacy Docker production** (not used on Stayline VPS): older docs referenced `docker compose` in `PROD_APP_DIR`; the current workflow uses **`deploy-vps-production.sh`** instead.

### 7.3 `docker-hub-publish.yml` (optional)

- **Trigger:** Manual **Run workflow** in GitHub Actions UI.
- **Secrets:** `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`.
- Builds and pushes `skyline-backend`, `skyline-db`, and `skyline-frontend` with tags `latest` and `sha-<git SHA>` (same images as the `docker-hub` job in `backend-test.yml` on `main`).

---

## 8. Security notes for CI/CD

- Rotate **SSH keys** and **Docker Hub tokens** periodically.
- Use **environment** protection rules for `production` in GitHub.
- Never commit `.env`; use **secrets** and server-side env files.

---

## 9. Related documentation

| Topic | Document |
|--------|----------|
| Doc index | [DOCUMENTATION_MAP.md](DOCUMENTATION_MAP.md) |
| Full install | [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md) |
| Docker deploy | [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md), [DOCKER_HUB_DEPLOY.md](DOCKER_HUB_DEPLOY.md) |
| Redis (Windows) | [REDIS_SETUP_WINDOWS.md](REDIS_SETUP_WINDOWS.md) |
| Backend commands | [backend/README.md](../backend/README.md) |
| API | [API_REFERENCE.md](API_REFERENCE.md) |

---

*Last updated: April 2026 — aligns backend CI Django settings, Docker Hub workflow, and English ops documentation.*
