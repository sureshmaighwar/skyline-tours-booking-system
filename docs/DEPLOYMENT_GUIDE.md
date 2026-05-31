# Deployment Guide — Skyline Tours Room Booking

Step-by-step deployment for the **backend** (Django, PostgreSQL, Redis, Celery, Nginx). The **mobile app** is built with EAS and is not deployed via Docker.

---

## 1. Prerequisites

- Docker and Docker Compose (v2+)
- Git
- **For production server:** Linux (Ubuntu 22.04 LTS recommended), 2+ CPU, 2GB+ RAM
- Domain and DNS pointing to the server (for SSL)

---

## 2. Local development on Windows

Use **Docker Desktop for Windows** to run the backend stack on your machine.

**Install Docker Desktop**

1. Download: [Docker Desktop for Windows](https://docs.docker.com/desktop/install/windows-install/).
2. Enable **WSL 2** if prompted (recommended).
3. After install, start Docker Desktop and ensure the engine is running.

**Clone and run (PowerShell or Git Bash)**

```powershell
# In your project folder (e.g. skyline_booking)
cd "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking"

# Copy env and edit if needed
copy .env.example .env

# Start all services (db, redis, web, celery, celery-beat, nginx)
docker compose up -d

# Or development with hot reload (code mounted)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d
```

- **API:** http://localhost:8000 (or http://localhost if Nginx is up on port 80)
- **Health:** http://localhost:8000/api/health/
- **Admin:** http://localhost:8000/admin/

**First-time: migrations and static**

```powershell
docker compose exec web python manage.py migrate --noinput
docker compose exec web python manage.py collectstatic --noinput
```

**Scripts on Windows**

The `scripts/` folder contains `.sh` (Bash) scripts. On Windows you can:

- Run them in **Git Bash** (e.g. `bash scripts/backup.sh`), or
- Use the equivalent **PowerShell / Docker commands**:
  - Migrate: `docker compose exec web python manage.py migrate --noinput`
  - Collectstatic: `docker compose exec web python manage.py collectstatic --noinput`
  - Restart: `docker compose restart`

**Deploy script (`deploy.sh`)** is for SSH deployment to a **remote Linux server**; run it from Git Bash or WSL if you deploy from your Windows machine.

---

## 3. Server setup (Linux — production / staging)

*Use this section when deploying to a remote Linux server (e.g. Ubuntu).*

```bash
# Install Docker (Ubuntu)
sudo apt update && sudo apt install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture)] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update && sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# Add user to docker group
sudo usermod -aG docker $USER
# Log out and back in
```

---

## 4. Clone and configure (on server)

```bash
cd /opt
sudo git clone https://github.com/sureshbarach2001/skyline-tours-booking-system.git skyline-booking
cd skyline-booking
```

Create production env (never commit real values):

```bash
cp .env.production.example .env.production
# Edit .env.production: set DJANGO_SECRET_KEY, POSTGRES_PASSWORD, ALLOWED_HOSTS, CORS, etc.
nano .env.production
```

For Compose, use `.env` (or symlink): `ln -s .env.production .env`

---

## 5. Run with Docker Compose

**Development (hot reload):**

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d
# Backend: http://localhost:8000
```

**Production:**

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

Services: **web** (Gunicorn), **db** (PostgreSQL 15), **redis**, **celery**, **celery-beat**, **nginx**.

*On Windows, use the same commands in PowerShell or Git Bash from your project folder.*

---

## 6. First-time setup (migrations, static)

```bash
# Migrations
docker compose exec web python manage.py migrate --noinput

# Static files
docker compose exec web python manage.py collectstatic --noinput

# Create superuser (optional)
docker compose exec web python manage.py createsuperuser

# Create staff users (optional)
docker compose exec web python manage.py create_staff_user
```

---

## 7. Nginx and SSL (Let's Encrypt) — Linux server only

Install Certbot:

```bash
sudo apt install -y certbot
```

Obtain certificate (replace with your real domain, e.g. `staylinebooking.com` and `www.staylinebooking.com`):

```bash
sudo certbot certonly --standalone -d yourdomain.com -d www.yourdomain.com
# Certificates in /etc/letsencrypt/live/yourdomain.com/
```

Copy or symlink into project (so Nginx container can read them):

```bash
sudo mkdir -p /opt/skyline-booking/nginx/ssl
sudo cp /etc/letsencrypt/live/yourdomain.com/fullchain.pem /opt/skyline-booking/nginx/ssl/
sudo cp /etc/letsencrypt/live/yourdomain.com/privkey.pem /opt/skyline-booking/nginx/ssl/
sudo chown -R $USER:$USER /opt/skyline-booking/nginx/ssl
```

Uncomment the HTTPS server block in `nginx/nginx.conf` and set `server_name` and paths. Restart Nginx container:

```bash
docker compose restart nginx
```

**Auto-renewal (cron):**

```bash
sudo crontab -e
# Add: 0 3 * * * certbot renew --quiet --deploy-hook "cd /opt/skyline-booking && docker compose cp /etc/letsencrypt/live/yourdomain.com/ nginx:/etc/nginx/ssl/"
# Or use a script that copies certs and restarts nginx.
```

---

## 8. Deployment scripts

From project root:

| Script | Purpose |
|--------|---------|
| `./scripts/deploy.sh [staging\|production] [user@host]` | SSH deploy: pull, build, up, migrate, collectstatic |
| `./scripts/migrate.sh [--container]` | Run migrations (local or in container) |
| `./scripts/collectstatic.sh [--container]` | Collect static files |
| `./scripts/restart.sh` | Restart all Compose services |
| `./scripts/backup.sh` | Database backup (local + optional S3) |
| `./scripts/restore.sh <backup.sql.gz>` | Restore database from backup |

**Linux/Mac:** `chmod +x scripts/*.sh`  
**Windows:** Run scripts in **Git Bash** (e.g. `bash scripts/backup.sh`) or use the equivalent Docker/PowerShell commands above.

---

## 9. CI/CD (GitHub Actions)

- **backend-test.yml** — Runs on push/PR to `backend` or `main`: pytest with PostgreSQL and Redis.
- **deploy-staging.yml** — On push to `develop`: SSH to staging server, pull, build, up. Requires secrets: `STAGING_HOST`, `STAGING_USER`, `STAGING_SSH_KEY`, `STAGING_APP_DIR`, `STAGING_HEALTH_URL`.
- **deploy-production.yml** — On push to `main`: same for production. Secrets: `PROD_HOST`, `PROD_USER`, `PROD_SSH_KEY`, `PROD_APP_DIR`, `PROD_HEALTH_URL`.

Configure secrets in GitHub: **Settings → Secrets and variables → Actions**.

---

## 10. Health and rollback

**Health check:** `GET /api/health/` — Returns 200 if app and DB are OK.

**Rollback:** Revert Git and redeploy:

```bash
git fetch origin main
git reset --hard <previous-commit>
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
docker compose exec web python manage.py migrate --noinput
```

---

## 11. Mobile app (EAS / native)

The mobile app is **not** in Docker. Build with **EAS Build** (Expo). Set **`EXPO_PUBLIC_API_URL`** to your live API base including `/api`, for example:

- Same domain as the website: `https://yourdomain.com/api`
- Separate API host: `https://api.yourdomain.com/api`

Match **`EXPO_PUBLIC_WEB_URL`** and OAuth console origins to the domain users open in the browser for web login.

---

## 12. VPS: Expo Web + Django on one domain (recommended)

When the **marketing/booking site** (Expo web export) and the **API** share one hostname (e.g. `https://yourdomain.com`), configure the following so URLs stay consistent.

**1. Django (`.env` / `.env.production` on the server)**

- `ALLOWED_HOSTS` — your apex and `www` (comma-separated, no scheme).
- `TRUST_BEHIND_PROXY=1` when TLS terminates at Nginx.
- `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` — full `https://...` origins for the site (both apex and `www` if you use both).
- `FRONTEND_URL` and `PAYMENT_CALLBACK_BASE_URL` — same `https://` base you show to users (see `.env.production.example`).

**2. Nginx (host or container)**

The repo’s sample `nginx/nginx.conf` sends all traffic to Gunicorn. For Expo Web static files, use a **site** config that:

- Proxies **`/api/`** (and optionally `/admin/`, `/static/`, `/media/` as in the sample) to Gunicorn, with `Host`, `X-Forwarded-For`, and `X-Forwarded-Proto`.
- Serves the **Expo web `dist/`** (or `web-build/`) as **`/`** with `try_files $uri $uri/ /index.html` for client-side routing.

**3. Build the web bundle on CI or your machine**

```bash
cd mobile
# Use npm script so EXPO_PLATFORM=web is set (plain `expo export -p web` runs NativeWind Babel and can fail with PostCSS async errors).
EXPO_PUBLIC_API_URL=https://yourdomain.com/api npm run web:build
```

Upload the export output to the directory Nginx uses as `root`. The app’s `getApiBaseUrlResolved()` also maps production web to **same-origin `/api`** when the env still points at localhost, but you should still set **`EXPO_PUBLIC_API_URL`** correctly for EAS and for clarity.

**4. Database**

If PostgreSQL runs on another host, set `POSTGRES_HOST` / password to match `pg_hba` and Django; a wrong password surfaces as HTTP 500 on any DB-backed endpoint.

---

## 13. Update an existing production VPS from GitHub (`git pull`)

**Automated (recommended):** Push to **`main`** triggers GitHub Actions: Backend tests → Frontend tests → **`scripts/deploy-vps-production.sh`** on the VPS (backup, migrate, frontend build, health check). See [VPS_AUTO_DEPLOY.md](VPS_AUTO_DEPLOY.md). Pause deploy: set repository variable **`ENABLE_PRODUCTION_DEPLOY=false`**.

**Manual** — use when debugging or Actions is unavailable:

Use this when the app is **already live** on the server (e.g. under `/var/www/stayline/skyline_booking`), env files exist, and you only need to ship code from `main`.

**On your Windows machine (push code):**

1. Open **Git Bash** or **Windows Terminal** (avoid Cursor’s terminal if `git` fails due to the apostrophe in `Project's`).
2. `cd` to the repo root using **`-LiteralPath`** in PowerShell, or `git -C "E:\Project's\Sky-Line-Tours\Room-Booking\Deployment\skyline_booking" status`.
3. Do **not** commit real secrets: keep `mobile/.env`, root `.env`, and any `*Copy.env` files untracked (they are gitignored).
4. `git add` / `git commit` / `git push origin main` (use the commit message suggested in the project README or chat).

**On the Ubuntu VPS (pull and apply):**

**If `git fetch` / `git pull` fails with `fatal: detected dubious ownership`:** Git is protecting you because `/var/www/...` is owned by another user (e.g. `root` or `www-data`) than your SSH user. Pick one approach:

- **Trust this repo path** (one line, run as the same user that will run `git`):

  ```bash
  git config --global --add safe.directory /var/www/stayline/skyline_booking
  ```

- **Or align ownership** so your deploy user owns the tree (adjust user and path):

  ```bash
  sudo chown -R deploy:deploy /var/www/stayline/skyline_booking
  ```

Do **not** run `git init` on an existing clone; it is not the fix. Use `git remote -v` to confirm `origin`; avoid adding `origin` twice.

```bash
# 1) Application source (adjust path if your layout differs)
cd /var/www/stayline/skyline_booking

# 2) Save local-only files if you ever edited tracked files by mistake, then pull
git fetch origin
git status   # should NOT show modified .env with secrets you need to keep only on server
git pull origin main

# 3) Backend (systemd Gunicorn example — adjust service name if yours differs)
cd backend
source .venv/bin/activate
pip install -r requirements.txt   # when requirements changed
python manage.py migrate --noinput
deactivate
sudo systemctl restart stayline-gunicorn

# 4) Optional: Celery / Redis consumers if you use them
# sudo systemctl restart stayline-celery   # example only

# 5) Expo web static site (if you serve dist/ from this repo on the same machine)
cd /var/www/stayline/skyline_booking/mobile
# Ensure production env for the *build* (EXPO_PUBLIC_*); server files mobile/.env are not in Git.
npm ci
EXPO_PUBLIC_API_URL=https://staylinebooking.com/api \
EXPO_PUBLIC_WEB_URL=https://staylinebooking.com \
npm run web:build
# Deploy the new dist/ to the directory Nginx uses as root (rsync/cp — match your playbook), then:
sudo nginx -t && sudo systemctl reload nginx
```

**Important:**

- **Never `git pull` over** server-only secrets: if `.env` is tracked by mistake, fix that in Git first. Normal setup keeps `.env` gitignored; only `.env.example` is in the repo.
- After each web deploy, **`index.html` should load a new `index-*.js` hash**; set short cache headers for `index.html` so browsers pick up new bundles.
- If the DB lives only on the server, **migrations run on the VPS** after pull (as above).

---

See also: [BACKUP_RESTORE.md](BACKUP_RESTORE.md), [MONITORING.md](MONITORING.md).
