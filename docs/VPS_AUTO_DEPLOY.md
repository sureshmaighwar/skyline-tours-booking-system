# VPS Auto-Deploy (Stayline Production)

Production at **staylinebooking.com** uses **systemd Gunicorn + host Nginx + PostgreSQL** (not Docker). Pushes to **`main`** run tests then deploy via GitHub Actions.

## Flow

```
git push main → Backend tests → Frontend tests → Deploy Production
                                              → scripts/deploy-vps-production.sh on VPS
```

Each deploy: **DB backup** → git pull → **migrate** → collectstatic → gunicorn restart → **npm web:build** → nginx reload → health check. On failure: **rollback** code + frontend dist.

## GitHub secrets (Settings → Secrets → Actions)

Set these under **Repository secrets** *or* the **`production` environment** (the deploy job uses `environment: production` — environment secrets override repo secrets).

| Secret | Correct value |
|--------|----------------|
| `PROD_HOST` | `staylinebooking.com` **or** `63.250.35.10` — **not** `server1.staylinebooking.com` (that hostname does not exist in DNS) |
| `PROD_USER` | `deploy` |
| `PROD_SSH_KEY` | Full **private** key for the `deploy` user (see below) |
| `PROD_APP_DIR` | `/var/www/stayline/skyline_booking` |
| `PROD_HEALTH_URL` | `https://staylinebooking.com` |

### PROD_SSH_KEY format

Paste the **entire** private key file, including the first and last lines, for example:

```
-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1lZDI1NTE5AAAA...
...
-----END OPENSSH PRIVATE KEY-----
```

Or RSA format:

```
-----BEGIN RSA PRIVATE KEY-----
MIIEpAIBAAKCAQEA...
...
-----END RSA PRIVATE KEY-----
```

**On the VPS**, the matching **public** key must be in `/home/deploy/.ssh/authorized_keys`.

Generate on your PC (if needed):

```bash
ssh-keygen -t ed25519 -C "github-deploy" -f deploy_github -N ""
# Public → VPS authorized_keys; private → GitHub PROD_SSH_KEY secret
cat deploy_github.pub   # add to VPS
cat deploy_github       # paste into GitHub secret
```

Test from your machine before re-running Actions:

```bash
ssh -i deploy_github deploy@staylinebooking.com "echo ok"
```

## Repository variables

| Variable | Value | Purpose |
|----------|-------|---------|
| `ENABLE_PRODUCTION_DEPLOY` | `true` / `false` | Pause auto-deploy without disabling tests |
| `ENABLE_DOCKER_HUB_PUSH` | `true` | Push backend/db/frontend images to Docker Hub after backend tests pass |

## Server prerequisites

- `deploy` user with repo ACLs and passwordless sudo for `systemctl restart stayline-gunicorn`, `nginx -t`, `systemctl reload nginx`, `sudo -u stayline`, and **`sudo -u postgres psql`** (migrations ownership fix)
- **GitHub read access on VPS (one-time):** HTTPS `git pull` prompts for a password and fails in CI. Run once as root:

```bash
cd /var/www/stayline/skyline_booking
bash scripts/setup-vps-git-deploy-key.sh
```

Add the printed public key under **GitHub repo → Settings → Deploy keys** (read-only). Then verify:

```bash
sudo -u stayline env GIT_SSH_COMMAND="ssh -i /home/stayline/.ssh/github_deploy -o IdentitiesOnly=yes" \
  git -C /var/www/stayline/skyline_booking fetch origin main
```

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

## Troubleshooting deploy failures

| Log message | Cause | Fix |
|-------------|-------|-----|
| `no such host` / DNS lookup failed | Wrong `PROD_HOST` | Use `staylinebooking.com` or server IP `63.250.35.10` |
| `ssh: no key found` | Empty or truncated `PROD_SSH_KEY` | Re-paste full private key with `BEGIN`/`END` lines |
| `Missing GitHub secrets` | Secret not set in repo **or** `production` environment | Add all five secrets where the deploy job reads them |
| `fatal: could not read Username for 'https://github.com'` | VPS git remote is HTTPS without stored credentials | Run `bash scripts/setup-vps-git-deploy-key.sh` on VPS; add deploy key on GitHub |
| `EACCES` on `/tmp/metro-file-map` | Metro cache in `/tmp` owned by another user | Fixed in deploy script via `TMPDIR=mobile/.cache/tmp`; re-run deploy |
| `502 Bad Gateway` on `/api/*` | Gunicorn down or socket missing | PuTTY: `sudo systemctl restart stayline-gunicorn && curl -sS https://staylinebooking.com/api/health/` |
| `sudo: a password is required` | Deploy script used `sudo chown` without NOPASSWD | Fixed: file ops run as `stayline`; merge latest deploy script |

After fixing secrets, re-run: **Actions → Deploy Production → Run workflow**.

## Pipeline verification

After the CI/CD workflow is merged, each push to `main` should run Backend tests, Frontend tests, and Deploy Production in sequence. Last verified: automated deploy pipeline enabled on production VPS.

## Related

- [OPERATIONS_AND_CI_CD.md](OPERATIONS_AND_CI_CD.md) §7
- [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) §13
