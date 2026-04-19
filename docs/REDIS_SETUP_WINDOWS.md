# Redis on Windows (Skyline Room Booking)

The API uses Redis for caching (`django-redis`), Celery broker/result, and Django Channels. If Redis is not running, cache access fails quickly (short socket timeouts), `apps.core.cache` helpers fall back without crashing, and admin stats use optimized SQL instead of slow Python loops.

## Enable Redis in `.env` (skyline_booking/.env)

1. **Start Redis** (see Docker section below): `docker compose up -d redis` from the folder that contains `docker-compose.yml`.
2. **Turn Redis on in config**: do **not** set `USE_LOCAL_CACHE=1`. Comment it out or remove that line. With `USE_LOCAL_CACHE=1`, Django uses in-memory cache and in-memory Channels — Redis is ignored.
3. **URLs for “Django on PC, Redis in Docker”** (default in `.env.example`):

   - Prefer **`127.0.0.1`**, not `localhost`, on Windows with Docker Desktop.  
   - `REDIS_URL=redis://127.0.0.1:6379/0` — cache  
   - `CELERY_BROKER_URL=redis://127.0.0.1:6379/1` — Celery broker  
   - `CELERY_RESULT_BACKEND=redis://127.0.0.1:6379/2` — Celery results  
   - Channels uses **DB 3** automatically (`CHANNELS_REDIS_URL` is optional; settings derive `redis://…/3` from `REDIS_URL`).

   **`redis-cli ping` inside the container proves Redis works in Docker only.** It does **not** prove your PC can talk to the published port. Always test from the host (see below).

### Error `(10054, 'An existing connection was forcibly closed by the remote host')`

Typical when **Celery** or **Django** on Windows connects to `redis://localhost:6379/...`: `localhost` resolves to **IPv6** (`::1`) first, while Docker publishes Redis on **IPv4**. The TCP session can connect then reset while reading.

**Fix:** Use `redis://127.0.0.1:6379/...` in `.env`, or rely on `config.settings` (it rewrites `localhost` → `127.0.0.1` on Windows unless `REDIS_USE_IPV4_LOOPBACK=0`). Restart Django, Celery worker, and Celery beat after changing URLs.

4. Restart the Django process after changing `.env`.

## Celery worker (required for “green” Celery + background tasks)

Admin **System health** pings the broker Redis (`CELERY_BROKER_URL`) and asks running workers to respond. If Redis is up but **no worker** is started, you will see **No Celery workers** (warning) — that is expected until you start a worker.

From `skyline_booking/backend` with your virtualenv activated:

```powershell
celery -A config worker -l info
```

On Windows, `config/celery.py` already sets `worker_pool=solo`; if you still hit pool errors:

```powershell
celery -A config worker -l info -P solo
```

Optional (scheduled tasks, second terminal):

```powershell
celery -A config beat -l info --scheduler django_celery_beat.schedulers:DatabaseScheduler
```

**Docker Compose “full stack”** (backend container): use host `redis` not `localhost` — see `.env.production.example` (`REDIS_URL=redis://redis:6379/0`).

## Option 1: Docker (recommended)

```bash
docker run -d -p 6379:6379 --name skyline-redis redis:7-alpine
```

Always publish **host port 6379** (`-p 6379:6379`) if Django runs on the PC and Redis runs only inside Docker. Without that mapping, the container can be “running” in Docker Desktop but **`localhost:6379` on Windows will not reach Redis**.

This project’s `docker-compose.yml` already maps **`6379:6379`** on the `redis` service — prefer `docker compose up -d redis` from the folder that contains that file.

### Troubleshooting: `dockerDesktopLinuxEngine` / “The system cannot find the file specified”

If **every** command fails, for example:

```text
failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine
open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified.
```

then **Redis is not the problem** — the **Docker CLI cannot talk to the Docker Engine**. Until this is fixed, `docker compose exec redis …` and `docker run …` will all fail.

**What it means:** On Windows, Docker Desktop exposes a **named pipe** so `docker.exe` can send commands to the Linux engine. If that pipe is missing, the engine is not accepting connections (not started, still starting, or stuck after sleep/crash).

**What to do (in order):**

1. **Fully restart Docker Desktop** — tray icon → **Quit Docker Desktop**, wait ~10 seconds, start it again. Wait until the UI shows the engine is running (not only the window open).
2. In a **new** terminal, run `docker version`. You should see both **Client** and **Server** sections with version info. If **Server** is missing or errors, the daemon is still down.
3. If it persists: **WSL2** — open PowerShell as Administrator and run `wsl --shutdown`, then start Docker Desktop again (Docker uses WSL2 for the Linux VM).
4. Update **Docker Desktop** and run `wsl --update` if prompted (Settings → Resources → WSL integration can also be checked).

**Docker Desktop UI vs terminal:** The Containers screen can list containers from the last time the engine worked. If the engine is not running, the **terminal** will still fail with the pipe error until Docker is healthy again — fix Docker first, then test Redis.

### Verify on Windows (when `redis-cli` is not installed)

`redis-cli` is **not** included with Windows by default. Redis runs **inside** the container, so either run the CLI **inside** that container, or use a one-off client image.

From the folder that has `docker-compose.yml` (e.g. `skyline_booking/`):

```powershell
docker compose exec redis redis-cli ping
```

Expected: `PONG` (this checks Redis in the container, **not** the Windows→Docker port that Celery uses).

**Check the same path as Django/Celery (host → published port):**

```powershell
Test-NetConnection 127.0.0.1 -Port 6379 | Select-Object TcpTestSucceeded
```

From `skyline_booking/backend` with the project venv:

```powershell
.venv\Scripts\python -c "import redis; print(redis.Redis(host='127.0.0.1', port=6379, socket_connect_timeout=2).ping())"
```

Expected: `True`. If this fails but `docker compose exec redis redis-cli ping` works, the port is not published to the host or a firewall is blocking.

If you used a standalone container (e.g. `skyline-redis`):

```powershell
docker exec skyline-redis redis-cli ping
```

Without `exec`, you can ping **localhost:6379** using a throwaway Redis image (no install on the PC):

```powershell
docker run --rm redis:7-alpine redis-cli -h host.docker.internal -p 6379 ping
```

On some setups, `-h 127.0.0.1` works from this one-off container instead of `host.docker.internal`.

### Verify when `redis-cli` is on your PATH (Linux/macOS/WSL)

```bash
redis-cli ping
```

Expected: `PONG`.

## Option 2: WSL2 (Ubuntu)

```bash
sudo apt update
sudo apt install redis-server
sudo service redis-server start
redis-cli ping
```

## Option 3: Memurai (Redis-compatible on Windows)

Download from [Memurai](https://www.memurai.com/) and run as a Windows service.

## Run Django without Redis (development)

In `.env` set:

```env
USE_LOCAL_CACHE=1
```

This switches Django to LocMem cache and in-memory Channels. Celery still expects a broker unless you also change broker settings or skip workers.

## docker-compose

If your repo includes a `redis` service, start it with:

```bash
docker compose up -d redis
```

## Celery on Windows

**Prefork (`--pool=prefork`, the default on Linux) does not work reliably on Windows** — you get `PermissionError`, `WinError 5`, or invalid handles from `billiard` when worker processes spawn.

**Fix (already applied in `config/celery.py`):** on `win32`, the app sets `worker_pool=solo` and `worker_prefetch_multiplier=1`, so this is enough:

```powershell
cd skyline_booking\backend
.venv\Scripts\activate
celery -A config worker -l info
```

You can still pass `--pool=solo` explicitly; it matches the default on Windows.

**Beat** (scheduler, separate terminal):

```powershell
celery -A config beat -l info --scheduler django_celery_beat.schedulers:DatabaseScheduler
```

**Optional:** double-click `scripts/start-windows-dev.bat` (starts Redis via Compose if available, then opens Django + worker + beat in separate windows).
