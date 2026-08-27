# Docker Hub: Build and Push Images

**Language:** English  

This guide explains how to build the **Skyline / Stayline** backend, database, and **frontend (Expo web)** images and push them to [Docker Hub](https://hub.docker.com/). Default examples use the namespace **`sainsuresh`** — replace with **your** Docker Hub username or organization.

---

## Prerequisites

- [Docker](https://docs.docker.com/get-docker/) installed (Docker Desktop on Windows/macOS, or Engine on Linux).
- A [Docker Hub](https://hub.docker.com/) account.
- Repository checkout with **`skyline_booking`** as the working directory containing `backend/`, `docker/db/`, `docker/frontend/`, `mobile/`, and `shared/`.

---

## 1. Log in to Docker Hub

```bash
docker login -u YOUR_DOCKERHUB_USER
```

Use your password or a **Personal Access Token** (recommended):  
Docker Hub → **Account Settings** → **Security** → **New Access Token**.

---

## 2. Build the backend image

From **`skyline_booking/`** (directory that contains `docker-compose.yml`):

```bash
docker build -t sainsuresh/skyline-backend:latest ./backend
```

This uses **`backend/Dockerfile`** (Python 3.11-slim, Gunicorn, health check on `/api/health/`).

### Optional: version tag

```bash
set VERSION=1.2.0
docker build -t sainsuresh/skyline-backend:%VERSION% -t sainsuresh/skyline-backend:latest ./backend
```

(Linux/macOS: `export VERSION=1.2.0` and use `$VERSION` in `-t` flags.)

---

## 3. Build the database image

```bash
docker build -t sainsuresh/skyline-db:latest ./docker/db
```

This extends **`postgres:15-alpine`** and may run **`docker/db/init.sql`** on first start.

---

## 4. Build the frontend image (Expo web)

The app in **`mobile/`** is Expo (React Native). The web bundle is produced with **`npx expo export -p web`** (output: **`mobile/dist`**), then served by **nginx** in the image.

**Build context must be `skyline_booking/`** (the folder that contains both **`mobile/`** and **`shared/`** — Metro resolves `@shared/*` from there).

### Default build (use this if you have **not** deployed yet)

You do **not** need to fill anything. The Dockerfile already defaults to local URLs (`http://localhost:8000/api`, `ws://localhost:8000/ws`, `http://localhost:8080`). Just build and push — good for learning Docker Hub and for testing the full stack on **your own PC** (browser + `docker-compose.hub.yml` on the same machine).

```bash
docker build -f docker/frontend/Dockerfile -t sainsuresh/skyline-frontend:latest .
```

Later, when you buy a server and a domain, **rebuild** the image with real URLs (next section).

### Optional: local URLs explicit (same as defaults, matches `docker-compose.hub.yml` ports)

Only if you want to be explicit — still no public domain required:

**Windows (cmd):**

```cmd
set EXPO_PUBLIC_API_URL=http://localhost:8000/api
set EXPO_PUBLIC_WS_URL=ws://localhost:8000/ws
set EXPO_PUBLIC_WEB_URL=http://localhost:8080
docker build -f docker/frontend/Dockerfile -t sainsuresh/skyline-frontend:latest --build-arg EXPO_PUBLIC_API_URL=%EXPO_PUBLIC_API_URL% --build-arg EXPO_PUBLIC_WS_URL=%EXPO_PUBLIC_WS_URL% --build-arg EXPO_PUBLIC_WEB_URL=%EXPO_PUBLIC_WEB_URL% .
```

**Linux/macOS:**

```bash
export EXPO_PUBLIC_API_URL=http://localhost:8000/api
export EXPO_PUBLIC_WS_URL=ws://localhost:8000/ws
export EXPO_PUBLIC_WEB_URL=http://localhost:8080
docker build -f docker/frontend/Dockerfile -t YOUR_DOCKERHUB_USER/skyline-frontend:latest \
  --build-arg EXPO_PUBLIC_API_URL \
  --build-arg EXPO_PUBLIC_WS_URL \
  --build-arg EXPO_PUBLIC_WEB_URL \
  .
```

### Production: set `EXPO_PUBLIC_*` after you have a **real** domain / HTTPS

Expo inlines these into the static bundle. Replace the placeholders below with **your** public URLs (what the **browser** will call). `example.com` is only an illustration — do not copy it unless that is your domain.

**Windows (cmd):**

```cmd
set EXPO_PUBLIC_API_URL=https://YOUR-API-HOST.example/api
set EXPO_PUBLIC_WS_URL=wss://YOUR-API-HOST.example/ws
set EXPO_PUBLIC_WEB_URL=https://YOUR-FRONTEND-HOST.example
docker build -f docker/frontend/Dockerfile -t YOUR_DOCKERHUB_USER/skyline-frontend:latest --build-arg EXPO_PUBLIC_API_URL=%EXPO_PUBLIC_API_URL% --build-arg EXPO_PUBLIC_WS_URL=%EXPO_PUBLIC_WS_URL% --build-arg EXPO_PUBLIC_WEB_URL=%EXPO_PUBLIC_WEB_URL% .
```

**Linux/macOS:**

```bash
export EXPO_PUBLIC_API_URL=https://YOUR-API-HOST.example/api
export EXPO_PUBLIC_WS_URL=wss://YOUR-API-HOST.example/ws
export EXPO_PUBLIC_WEB_URL=https://YOUR-FRONTEND-HOST.example
docker build -f docker/frontend/Dockerfile -t YOUR_DOCKERHUB_USER/skyline-frontend:latest \
  --build-arg EXPO_PUBLIC_API_URL \
  --build-arg EXPO_PUBLIC_WS_URL \
  --build-arg EXPO_PUBLIC_WEB_URL \
  .
```

See **`mobile/.env.example`** for other optional `EXPO_PUBLIC_*` variables (OAuth, Sentry, etc.) — add matching `--build-arg` / `ENV` in **`docker/frontend/Dockerfile`** if you need them in the Hub image.

---

## 5. Push images

```bash
docker push sainsuresh/skyline-backend:latest
docker push sainsuresh/skyline-db:latest
docker push sainsuresh/skyline-frontend:latest
```

Push extra tags if you built them (e.g. `1.2.0`).

---

## 6. Windows one-shot script

From **`skyline_booking/`**, run:

```cmd
build-and-push-dockerhub.cmd
```

Edit the script to change **`sainsuresh`** to **`YOUR_DOCKERHUB_USER`** if needed. Set `EXPO_PUBLIC_*` in the same shell **before** running if you want production URLs in the frontend image.

---

## 7. Run stacks from Hub images

Update **`docker-compose.hub.yml`** so `image:` lines match your Hub namespace.

Then:

```bash
docker compose -f docker-compose.hub.yml pull
docker compose -f docker-compose.hub.yml up -d
```

- **Backend API:** host port **8000** → container `web`.
- **Frontend (static web):** host port **8080** → container `frontend` (nginx on port 80 inside the container).

First-time database and static files:

```bash
docker compose -f docker-compose.hub.yml exec web python manage.py migrate --noinput
docker compose -f docker-compose.hub.yml exec web python manage.py collectstatic --noinput
```

Ensure **`.env`** exists next to the compose file (see **`.env.example`**). Configure Django **`CORS_ALLOWED_ORIGINS`** (and related settings) so the browser may call your API from the frontend origin (e.g. `http://localhost:8080` or your public app URL).

---

## 8. Troubleshooting

| Issue | What to try |
|--------|-------------|
| **Build uses old layers** | `docker build --no-cache -t ... ./backend` |
| **Push denied** | `docker login` again; check repo name and permissions |
| **Compose pulls wrong namespace** | Edit `docker-compose.hub.yml` `image:` fields |
| **Health check fails in container** | Confirm `curl` and `/api/health/` are available inside image; check `ALLOWED_HOSTS` |
| **Frontend shows wrong API URL** | Rebuild frontend with correct `--build-arg EXPO_PUBLIC_*` — values are fixed at **build** time |
| **Frontend build: missing `shared/`** | Run `docker build` with context `.` from **`skyline_booking/`**, not from `mobile/` alone |
| **`Cannot find module 'babel-plugin-module-resolver'`** | The frontend Dockerfile must **not** set `NODE_ENV=production` before `npm ci` (devDependencies are needed for the Expo web bundle). Rebuild with the current `docker/frontend/Dockerfile`. |
| **`Use process(css).then(cb) to work with async plugins`** (NativeWind / PostCSS) | `expo export` workers may omit `EXPO_PLATFORM`. The Dockerfile sets **`ENV EXPO_PLATFORM=web`** so `babel.config.js` skips `nativewind/babel` on web. Rebuild with the current `docker/frontend/Dockerfile`. |

---

## 9. CI: automated push

Optional: enable **`.github/workflows/docker-hub-publish.yml`** and add GitHub secrets **`DOCKERHUB_USERNAME`** and **`DOCKERHUB_TOKEN`**. The workflow builds and pushes **backend**, **db**, and **frontend**. For production `EXPO_PUBLIC_*` values in CI, extend the frontend step with `build-args` (see section 4). See [OPERATIONS_AND_CI_CD.md](OPERATIONS_AND_CI_CD.md).

**Booking.com scraper + CardLock agent images** (separate Dockerfiles, optional monorepo workflow) are documented in **[DOCKER_SYNC_AGENTS.md](DOCKER_SYNC_AGENTS.md)**.

---

## Quick reference

| Command | Purpose |
|---------|---------|
| `docker build -t sainsuresh/skyline-backend:latest ./backend` | Build API image |
| `docker build -t sainsuresh/skyline-db:latest ./docker/db` | Build DB image |
| `docker build -f docker/frontend/Dockerfile -t sainsuresh/skyline-frontend:latest .` | Build Expo web + nginx image |
| `docker push sainsuresh/skyline-frontend:latest` | Publish frontend image |
| `docker compose -f docker-compose.hub.yml up -d` | Run published stack |
