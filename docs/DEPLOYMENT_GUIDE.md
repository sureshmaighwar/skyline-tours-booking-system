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

Obtain certificate (replace `api.skylinetours.com`):

```bash
sudo certbot certonly --standalone -d api.skylinetours.com
# Certificates in /etc/letsencrypt/live/api.skylinetours.com/
```

Copy or symlink into project (so Nginx container can read them):

```bash
sudo mkdir -p /opt/skyline-booking/nginx/ssl
sudo cp /etc/letsencrypt/live/api.skylinetours.com/fullchain.pem /opt/skyline-booking/nginx/ssl/
sudo cp /etc/letsencrypt/live/api.skylinetours.com/privkey.pem /opt/skyline-booking/nginx/ssl/
sudo chown -R $USER:$USER /opt/skyline-booking/nginx/ssl
```

Uncomment the HTTPS server block in `nginx/nginx.conf` and set `server_name` and paths. Restart Nginx container:

```bash
docker compose restart nginx
```

**Auto-renewal (cron):**

```bash
sudo crontab -e
# Add: 0 3 * * * certbot renew --quiet --deploy-hook "cd /opt/skyline-booking && docker compose cp /etc/letsencrypt/live/api.skylinetours.com/ nginx:/etc/nginx/ssl/"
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

## 11. Mobile app

The mobile app is **not** in Docker. Build and distribute with **EAS Build** (Expo). Configure `EXPO_PUBLIC_API_URL` to point to your deployed API (e.g. `https://api.skylinetours.com/api`).

---

See also: [BACKUP_RESTORE.md](BACKUP_RESTORE.md), [MONITORING.md](MONITORING.md).
