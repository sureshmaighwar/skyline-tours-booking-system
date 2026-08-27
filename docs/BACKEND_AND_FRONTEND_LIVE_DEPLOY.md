# Backend + Frontend Web — Live Deployment (Complete Guide)

**Language:** English  
**Scope:** End-to-end steps to run the **Django API (backend)** and **Expo web (frontend)** in production: what to configure, which files matter, and exact commands.

This guide complements [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md), [DOCKER_HUB_BUILD_PUSH.md](DOCKER_HUB_BUILD_PUSH.md), and [OPERATIONS_AND_CI_CD.md](OPERATIONS_AND_CI_CD.md).

---

## 1. What you are deploying

| Piece | Technology | How it runs in production |
|--------|------------|---------------------------|
| **Backend** | Django + Gunicorn | Docker image `backend/Dockerfile`, or Hub image `skyline-backend` |
| **Database** | PostgreSQL 15 | Container `db`, or Hub image `skyline-db` |
| **Cache / Celery** | Redis | Container `redis`; Celery worker + beat use same backend image |
| **API reverse proxy** | Nginx (optional path) | `nginx` service in `docker-compose.yml` — ports 80/443 |
| **Frontend web** | Static files from Expo (`expo export -p web`) | Separate image `docker/frontend/Dockerfile` → nginx on port 80 inside container; published as **8080** in `docker-compose.hub.yml` |

**Important:** You do **not** FTP-upload random folders. You either:

- **Clone Git** on the server and use Docker Compose, **or**
- **Pull images** from Docker Hub and use `docker-compose.hub.yml`.

The only files you create **on the server** (never committed to Git) are **environment files** (e.g. `.env` / `.env.production`) with secrets and production URLs.

---

## 2. Prerequisites

- **VPS** (Linux, e.g. Ubuntu 22.04), public IP, **SSH** access.
- **Docker** and **Docker Compose v2** plugin installed on the server.
- **Domain name(s)** (recommended): e.g. API `api.example.com`, app `app.example.com` (or single host — adjust CORS accordingly).
- **Git repository** with **`skyline_booking/`** as the repo root (see [OPERATIONS_AND_CI_CD.md §1.1](OPERATIONS_AND_CI_CD.md)) so `.github/workflows/` and compose paths match.
- **Docker Hub account** (if using pre-built images): username + access token.

---

## 3. Choose a deployment model

### Model A — Pull from Docker Hub (`docker-compose.hub.yml`)

**Best when:** You build images locally or in CI, push to Hub, and the server only **pulls** and **runs**.

- Edit **`docker-compose.hub.yml`** so every `image:` line uses **your** Hub namespace (default in repo may show `sainsuresh/...`).
- Create **`.env`** next to the compose file (copy from **`.env.example`**, merge production values from **`.env.production.example`**).
- **Rebuild and push** the **frontend** image whenever public URLs (`EXPO_PUBLIC_*`) change — old bundles still point to old API URLs.

**Ports (default in compose):**

- Backend API: host **8000** → container `web`.
- Frontend static site: host **8080** → container `frontend` (nginx).

You typically put **HTTPS** in front with a host nginx or a load balancer (see §8).

### Model B — Build on server from Git (`docker-compose.yml` + `docker-compose.prod.yml`)

**Best when:** You want the server to `git pull` and `docker compose build` on each deploy.

- Clone repo on server into e.g. `/opt/skyline-booking` (the folder that contains **`docker-compose.yml`**).
- Use **`.env.production`** referenced by `docker-compose.prod.yml` for `web` / celery services.
- **Frontend web** is **not** included in `docker-compose.prod.yml` by default — for full stack you still build/serve the frontend via Model A’s image, a separate static host, or extend Compose.

The GitHub workflow **`deploy-production.yml`** follows this pattern for **backend only** (build `web`, `celery`, `celery-beat` — **not** the `frontend` image).

---

## 4. Files that matter (reference — nothing to “upload” except secrets)

| Location | Role |
|----------|------|
| `skyline_booking/docker-compose.yml` | Base stack: db, redis, web, celery, celery-beat, nginx |
| `skyline_booking/docker-compose.prod.yml` | Production overrides: `env_file: .env.production`, image build, no dev mounts |
| `skyline_booking/docker-compose.hub.yml` | Hub images: `frontend`, `web`, `db`, redis, celery |
| `skyline_booking/backend/Dockerfile` | Backend image |
| `skyline_booking/docker/frontend/Dockerfile` | Frontend web build + nginx |
| `skyline_booking/.env.example` | Template for local `.env` |
| `skyline_booking/.env.production.example` | Template for server `.env.production` |
| `skyline_booking/nginx/nginx.conf` | API nginx (static, media, proxy to Gunicorn) |
| `skyline_booking/mobile/.env.example` | Lists all `EXPO_PUBLIC_*` used by the app (match in Docker build-args for production) |

**On the server you must have:**

- A valid **`.env`** (for Hub compose) **or** **`.env.production`** (for prod overlay), **not** committed to Git.
- Optionally **TLS certs** under `nginx/ssl/` if you terminate HTTPS in the project nginx (see [DEPLOYMENT_GUIDE.md §7](DEPLOYMENT_GUIDE.md)).

---

## 5. Backend — environment variables (production)

Copy **`.env.production.example`** to **`.env.production`** on the server and set real values. For **`docker-compose.hub.yml`**, copy **`.env.example`** to **`.env`** and align variables (Hub file uses `env_file: .env`).

### 5.1 Required changes from local dev

| Variable | What to set |
|----------|-------------|
| `DJANGO_SECRET_KEY` | Long random string; never reuse dev key |
| `DJANGO_DEBUG` | `False` |
| `ALLOWED_HOSTS` | Your API host(s), comma-separated: `api.example.com,.example.com` |
| `POSTGRES_PASSWORD` | Strong password; user/db names as you prefer |
| `POSTGRES_HOST` | `db` inside Docker network |
| `CORS_ALLOWED_ORIGINS` | Exact browser origins for your **web app**, e.g. `https://app.example.com` (include `www` and non-`www` if both used) |
| `CSRF_TRUSTED_ORIGINS` | `https://api.example.com,https://app.example.com` (all sites that POST to Django from the browser) |
| `FRONTEND_URL` | Public URL of the **website** (Expo web), e.g. `https://app.example.com` |
| `REDIS_URL` / `CELERY_*` | Use Docker service names, e.g. `redis://redis:6379/0` (see `.env.example` comments) |

### 5.2 Optional but common for live

| Variable | Purpose |
|----------|---------|
| `PAYMENT_CALLBACK_BASE_URL` | Public API base for payment redirects |
| OAuth secrets | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `FACEBOOK_*` — register **production** redirect URIs in Google/Facebook consoles |
| `EMAIL_*` / `SENDGRID_API_KEY` | Real email delivery |
| `SENTRY_DSN` | Error monitoring |

After any `.env` change, **restart** containers:

```bash
docker compose -f docker-compose.hub.yml up -d
# or
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

---

## 6. Frontend web — build-time environment (`EXPO_PUBLIC_*`)

The Expo web bundle **bakes in** `EXPO_PUBLIC_*` at **build** time. Changing only the server `.env` **without** rebuilding the frontend image does **not** update the API URL in the browser.

### 6.1 Minimum variables for production

Set these as **Docker build arguments** when building `docker/frontend/Dockerfile` (from repo root **`skyline_booking/`**):

| Build arg | Example | Notes |
|-----------|---------|--------|
| `EXPO_PUBLIC_API_URL` | `https://api.example.com/api` | Must match how users reach the API (HTTPS in prod) |
| `EXPO_PUBLIC_WS_URL` | `wss://api.example.com/ws` | Use `wss://` when the page is served over HTTPS |
| `EXPO_PUBLIC_WEB_URL` | `https://app.example.com` | Origin of the web app |

Optional keys (OAuth, branding) are listed in **`mobile/.env.example`**; add **`ARG`/`ENV`** pairs to **`docker/frontend/Dockerfile`** if you need them in the image, or extend the Dockerfile — see [DOCKER_HUB_BUILD_PUSH.md §4](DOCKER_HUB_BUILD_PUSH.md).

### 6.2 Build and push commands (Linux/macOS)

From **`skyline_booking/`**:

```bash
export EXPO_PUBLIC_API_URL=https://api.example.com/api
export EXPO_PUBLIC_WS_URL=wss://api.example.com/ws
export EXPO_PUBLIC_WEB_URL=https://app.example.com

docker build -f docker/frontend/Dockerfile -t YOUR_DOCKERHUB_USER/skyline-frontend:latest \
  --build-arg EXPO_PUBLIC_API_URL \
  --build-arg EXPO_PUBLIC_WS_URL \
  --build-arg EXPO_PUBLIC_WEB_URL \
  .

docker push YOUR_DOCKERHUB_USER/skyline-frontend:latest
```

**Windows (cmd):** set variables with `set VAR=...` then same `docker build` with `%VAR%` as in [DOCKER_HUB_BUILD_PUSH.md](DOCKER_HUB_BUILD_PUSH.md).

### 6.2a Local static export (`npm run web:build`, NativeWind)

From **`mobile/`**, a static web bundle for hosting or Docker prep uses **`npm run web:build`**. That runs **`scripts/export-web.js`**, which sets **`EXPO_PLATFORM=web`** for the child process before **`npx expo export -p web`**. The flag keeps Babel from applying **`nativewind/babel`** on the web export path, avoiding the Metro/PostCSS async error: *Use process(css).then(cb) to work with async plugins*. Use the same script in CI or custom build steps if you previously called **`expo export -p web`** directly.

### 6.3 Run updated frontend on server

```bash
docker compose -f docker-compose.hub.yml pull frontend
docker compose -f docker-compose.hub.yml up -d frontend
```

---

## 7. Backend image — build and push (if using Hub)

From **`skyline_booking/`**:

```bash
docker build -t YOUR_DOCKERHUB_USER/skyline-backend:latest ./backend
docker push YOUR_DOCKERHUB_USER/skyline-backend:latest
```

Database image:

```bash
docker build -t YOUR_DOCKERHUB_USER/skyline-db:latest ./docker/db
docker push YOUR_DOCKERHUB_USER/skyline-db:latest
```

Update **`docker-compose.hub.yml`** `image:` lines to **`YOUR_DOCKERHUB_USER/...`** everywhere.

---

## 8. DNS and HTTPS (summary)

1. Point **A records** (or CNAME) for `api.example.com` and `app.example.com` to your server IP.
2. If the frontend listens on **8080** and API on **8000**, use **one** host nginx (or Traefik/Caddy) to:
   - Terminate TLS (Let’s Encrypt).
   - Proxy `https://app.example.com` → `http://127.0.0.1:8080`.
   - Proxy `https://api.example.com` → `http://127.0.0.1:8000` (or to port 80 if you use the stack’s `nginx` for API only — match your actual layout).
3. Copy certificates into **`nginx/ssl/`** if you use the bundled `nginx/nginx.conf` HTTPS block — full steps in [DEPLOYMENT_GUIDE.md §7](DEPLOYMENT_GUIDE.md).

---

## 9. First-time commands on the server (after `up -d`)

Use the compose file you chose:

**Hub stack:**

```bash
cd /path/to/skyline_booking   # directory containing docker-compose.hub.yml and .env

docker compose -f docker-compose.hub.yml pull
docker compose -f docker-compose.hub.yml up -d

docker compose -f docker-compose.hub.yml exec web python manage.py migrate --noinput
docker compose -f docker-compose.hub.yml exec web python manage.py collectstatic --noinput
```

**Git-based production overlay:**

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build

docker compose -f docker-compose.yml -f docker-compose.prod.yml exec web python manage.py migrate --noinput
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec web python manage.py collectstatic --noinput
```

**Optional:** create admin / staff users (see [backend/README.md](../backend/README.md)).

---

## 10. GitHub Actions — what is automated

| Workflow | Trigger | What it does |
|----------|---------|--------------|
| `deploy-production.yml` | Push to `main` | SSH to server: `git fetch` + reset, **build** `web`/`celery`/`celery-beat`, `up -d`, migrate, collectstatic |
| `deploy-staging.yml` | Push to `develop` | Same for staging |
| `docker-hub-publish.yml` | Manual | Build/push backend, db, frontend images (configure Hub secrets) |
| `backend-test.yml` | Push/PR | Tests; optional Docker Hub push on `main` if `ENABLE_DOCKER_HUB_PUSH=true` |

**Secrets required for deploy:** `PROD_HOST`, `PROD_USER`, `PROD_SSH_KEY`, `PROD_APP_DIR`, `PROD_HEALTH_URL` (and staging equivalents). See [OPERATIONS_AND_CI_CD.md §7.2](OPERATIONS_AND_CI_CD.md).

**Gap:** Default deploy workflow does **not** rebuild/publish the **frontend** image. After frontend URL changes, build/push **`skyline-frontend`** manually or extend CI with the correct `EXPO_PUBLIC_*` build-args.

---

## 11. Verification checklist

- [ ] `curl -sf https://api.example.com/api/health/` returns **200** (or `http://` during testing).
- [ ] Browser opens `https://app.example.com` and loads JS without mixed-content errors (API must be `https` if the page is `https`).
- [ ] Login / API calls succeed — if **CORS** errors appear, fix `CORS_ALLOWED_ORIGINS` (exact scheme + host + port).
- [ ] WebSocket features work — `EXPO_PUBLIC_WS_URL` must be **`wss://`** behind HTTPS.

---

## 12. When you change something

| Change | Action |
|--------|--------|
| Django code / backend deps | Rebuild backend image or `git pull` + `docker compose build web` + `up -d`; run **migrate** if migrations exist |
| Only `.env` on server | `docker compose up -d` (restart) — no frontend rebuild |
| Public API or app **URLs** | Update **backend** `.env` (CORS, FRONTEND_URL) **and** **rebuild frontend** with new `EXPO_PUBLIC_*` |
| Database password | Update `.env`, restart `db` + `web` (careful with data volume) |

---

## 13. Troubleshooting (quick)

| Symptom | Check |
|---------|--------|
| Frontend still calls `localhost` | Rebuild frontend Docker image with production build-args; redeploy |
| CORS error in browser | `CORS_ALLOWED_ORIGINS` must include exact frontend origin |
| 400 CSRF | `CSRF_TRUSTED_ORIGINS` |
| 502 / connection refused | Containers up, ports, firewall, nginx upstream hostnames (`web:8000` inside Compose network) |
| `InconsistentMigrationHistory` | [OPERATIONS_AND_CI_CD.md §7.1](OPERATIONS_AND_CI_CD.md) — `repair_bookings_0004_1` then `migrate` |

---

## 14. Related documentation

| Topic | Document |
|--------|----------|
| Docker Hub build/push details | [DOCKER_HUB_BUILD_PUSH.md](DOCKER_HUB_BUILD_PUSH.md) |
| SSL, scripts, rollback | [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) |
| CI/CD secrets, branches | [OPERATIONS_AND_CI_CD.md](OPERATIONS_AND_CI_CD.md) |
| Windows one-shot Hub build | `build-and-push-dockerhub.cmd` (repo root) |
| Mobile app (not Docker web) | [DEPLOYMENT_GUIDE.md §11](DEPLOYMENT_GUIDE.md), EAS |

---

*This document is the single place for “backend + frontend web go-live” steps; keep it updated when compose filenames or default ports change.*
