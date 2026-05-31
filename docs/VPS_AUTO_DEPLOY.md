# VPS Auto-Deploy (Stayline Production)

Production at **staylinebooking.com** uses **systemd Gunicorn + host Nginx + PostgreSQL** (not Docker). Pushes to **`main`** run tests then deploy via GitHub Actions.

## Flow

```
git push main → Backend tests → Frontend tests → Deploy Production
                                              → scripts/deploy-vps-production.sh on VPS
```

Each deploy: **DB backup** → git pull → **migrate** → collectstatic → gunicorn restart → **npm web:build** → nginx reload → health check. On failure: **rollback** code + frontend dist.

## GitHub secrets (Settings → Secrets → Actions)

| Secret | Example |
|--------|---------|
| `PROD_HOST` | `server1.staylinebooking.com` |
| `PROD_USER` | `deploy` |
| `PROD_SSH_KEY` | Private key for `deploy` user |
| `PROD_APP_DIR` | `/var/www/stayline/skyline_booking` |
| `PROD_HEALTH_URL` | `https://staylinebooking.com` |

## Repository variables

| Variable | Value | Purpose |
|----------|-------|---------|
| `ENABLE_PRODUCTION_DEPLOY` | `true` / `false` | Pause auto-deploy without disabling tests |
| `ENABLE_DOCKER_HUB_PUSH` | `true` | Push backend/db/frontend images to Docker Hub after backend tests pass |

## Server prerequisites

- `deploy` user with repo ACLs and passwordless sudo for `systemctl restart stayline-gunicorn`, `nginx -t`, `systemctl reload nginx`, and `sudo -u stayline` for backend/npm
- `backend/.venv`, Node 18+, `pg_dump`, `.env` at repo root
- Nginx `root` → `mobile/dist`

## Manual deploy (SSH)

```bash
cd /var/www/stayline/skyline_booking
bash scripts/deploy-vps-production.sh
```

## Pause deploy

Set **`ENABLE_PRODUCTION_DEPLOY=false`** in GitHub → Actions → Variables.

## Rollback

Deploy script rolls back **git SHA** and **frontend dist** on health-check failure. Database is **not** auto-restored. Use the backup path printed in logs:

```bash
bash scripts/restore.sh backups/skyline_YYYYMMDD_HHMMSS.sql.gz
```

## Verify after deploy

```bash
git log -1 --oneline
ls -lt backups/*.sql.gz | head -3
curl -sS https://staylinebooking.com/api/health/
```

Browser: hard refresh `/rooms` (`Ctrl+Shift+R`).

## Pipeline verification

After the CI/CD workflow is merged, each push to `main` should run Backend tests, Frontend tests, and Deploy Production in sequence. Last verified: automated deploy pipeline enabled on production VPS.

## Related

- [OPERATIONS_AND_CI_CD.md](OPERATIONS_AND_CI_CD.md) §7
- [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) §13
