# Git setup and push to GitHub

Use this guide to push the **Skyline Tours Room Booking** project to GitHub with a clear branch structure and meaningful commits.

**Repository:** `https://github.com/sureshbarach2001/skyline-tours-booking-system.git`

---

## Fast path — push the full tree (recommended, Apr 2026+)

All git commands run from **`skyline_booking/`** (the folder that contains `backend/`, `mobile/`, `docs/`).

1. Open **Command Prompt** (recommended if your path contains an apostrophe in `Project's` — some tools break on that character):

   ```cmd
   cd /d "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking"
   ```

2. Review what will ship: [COMMIT_MANIFEST_2026-04-14.md](COMMIT_MANIFEST_2026-04-14.md) (file list + Option A / Option B commits).

3. **One-step push** — double-click **`push_to_github.bat`** in `skyline_booking/` (same folder as `backend/`). It runs `git add -A`, then `git commit -F docs\COMMIT_BODY_OTA_2026.txt`, then `git push origin main`.

4. **Manual equivalent:**

   ```cmd
   git add -A
   git status
   git commit -F docs\COMMIT_BODY_OTA_2026.txt
   git push origin main
   ```

The long-form commit message lives in [COMMIT_BODY_OTA_2026.txt](COMMIT_BODY_OTA_2026.txt) so you get a **detailed, per-area explanation** in a single merge-style commit.

**If `cd` fails** (rare tools misparsing `Project's`), use the repo’s [git_helper.py](../git_helper.py) so the path is never typed into a broken shell:

```cmd
python path\to\skyline_booking\git_helper.py add -A
python path\to\skyline_booking\git_helper.py commit -F docs\COMMIT_BODY_OTA_2026.txt
python path\to\skyline_booking\git_helper.py push origin main
```

---

### Expo web static build (NativeWind)

Before pushing frontend changes that affect the web bundle, validate a local export from **`mobile/`**: **`npm run web:build`** runs **`scripts/export-web.js`**, which sets **`EXPO_PLATFORM=web`** for **`expo export -p web`** (required for NativeWind on web). See [BACKEND_AND_FRONTEND_LIVE_DEPLOY.md](BACKEND_AND_FRONTEND_LIVE_DEPLOY.md) section 6.2a.

---

## Branch strategy

| Branch | Purpose |
|--------|---------|
| **main** | Default (super) branch — full project; all other branches merge here |
| **backend** | Backend-focused work (Django API) |
| **frontend** | Mobile app work (React Native / Expo) |
| **shared** | Shared package (types, services, store, validators) |
| **docs** | Documentation-only changes |

---

## One-time setup (run from project root `skyline_booking/`)

Open **Command Prompt** or **PowerShell** and go to the project folder. If your path has an apostrophe (e.g. `Project's`), use quotes:

```cmd
cd "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking"
```

### 1. Initialize git and add remote

```bash
git init
git remote add origin https://github.com/sureshbarach2001/skyline-tours-booking-system.git
```

### 2. Ensure .gitignore is in place

The root `.gitignore` should ignore `.env`, `node_modules/`, `.venv/`, `__pycache__/`, etc. It’s already in the project; no change needed unless you want to add more entries.

---

## Meaningful commits (in order)

Run these from **`skyline_booking/`** (same folder as `backend/`, `mobile/`, `shared/`, `docs/`).

### Commit 1 — Root and config

```bash
git add .gitignore .env.example docker-compose.yml README.md
git commit -m "chore(root): add gitignore, env example, docker-compose and README

- .gitignore: Python, Node, env, IDE, backend/mobile/test exclusions
- .env.example: Django, Postgres, Redis, CORS, optional vars
- docker-compose.yml: db, redis, backend, celery services
- README.md: project overview, quick start, tech stack, docs index"
```

### Commit 2 — Documentation

```bash
git add docs/
git commit -m "docs: add central documentation

- DOCUMENTATION_MAP, FILE_STRUCTURE, PROJECT_OVERVIEW, ARCHITECTURE
- API_REFERENCE, INSTALLATION_GUIDE, DATABASE_SETUP
- MOBILE_ARCHITECTURE, MOBILE_MIGRATION_GUIDE, CODE_SHARING_GUIDE
- docs/README.md index; editor/README for editor exports"
```

### Commit 3 — Backend

```bash
git add backend/
git commit -m "feat(backend): Django 5.x REST API with all apps

- config: settings, urls, asgi, wsgi, celery
- apps/accounts: auth, JWT, email verification, password reset
- apps/rooms: room types, amenities, catalog, availability
- apps/bookings: reservations, holds, reviews, Celery tasks
- apps/door_locks: smart lock, access logs, encryption
- apps/payments: gateway, webhooks, refunds, Celery tasks
- apps/maintenance: room maintenance schedules
- backend/docs: Thunder Client, Redis, staff, testing, security, email, WebSocket"
```

### Commit 4 — Mobile app

```bash
git add mobile/
git commit -m "feat(mobile): React Native Expo app

- Expo Router (app/): auth, tabs, rooms, booking, account
- src: components, navigation, hooks, store
- NativeWind, React Native Paper, Zustand, Axios, Zod
- EAS build config (eas.json), app.json, metro/babel for shared"
```

### Commit 5 — Shared package

```bash
git add shared/
git commit -m "feat(shared): shared TypeScript package

- types, services, store, utils, validators, constants
- Used by mobile for API client, auth state, validation
- package.json and tsconfig for monorepo resolution"
```

---

## Create branches and push

### Set main as default and create branches

```bash
git branch -M main
git branch backend
git branch frontend
git branch shared
git branch docs
```

### Push all branches (first time)

```bash
git push -u origin main
git push -u origin backend
git push -u origin frontend
git push -u origin shared
git push -u origin docs
```

**If the remote already has a README/.gitignore** (e.g. you created the repo with “Add README” on GitHub) and you want your local project to be the source of truth, use **force push** for `main` once, then push the other branches normally:

```bash
git push -u origin main --force
git push -u origin backend
git push -u origin frontend
git push -u origin shared
git push -u origin docs
```

---

## GitHub: set main as default

1. Open: https://github.com/sureshbarach2001/skyline-tours-booking-system  
2. **Settings** → **General** → **Default branch**  
3. Choose **main** and save.

---

## Future workflow

- **Backend changes** → commit on `backend` (or a feature branch), then merge into `main`.  
- **Mobile/frontend changes** → commit on `frontend`, then merge into `main`.  
- **Shared code** → commit on `shared`, then merge into `main` (and update mobile/backend if needed).  
- **Docs only** → commit on `docs`, then merge into `main`.  
- **main** stays the “super” branch with the full project; other branches stay in sync by merging from `main` and pushing their specific work back into `main`.

---

## Optional: run all commands from a script

Save the following as **`push-to-github.cmd`** in `skyline_booking/` and run it from Command Prompt (after `cd`-ing into `skyline_booking`).  
**If you already ran `git init` and `git pull origin main` and got "untracked working tree files would be overwritten":** run the script anyway — it will commit your local files first; then use **force push** (below) to overwrite the remote with your project.

```batch
@echo off
set "ROOT=%~dp0"
cd /d "%ROOT%"

git init
git remote remove origin 2>nul
git remote add origin https://github.com/sureshbarach2001/skyline-tours-booking-system.git

git add .gitignore .env.example docker-compose.yml README.md
git commit -m "chore(root): add gitignore, env example, docker-compose and README"

git add docs/
git commit -m "docs: add central documentation"

git add backend/
git commit -m "feat(backend): Django 5.x REST API with all apps"

git add mobile/
git commit -m "feat(mobile): React Native Expo app"

git add shared/
git commit -m "feat(shared): shared TypeScript package"

git branch -M main
git branch backend
git branch frontend
git branch shared
git branch docs

echo.
echo Done. Push with:
echo   git push -u origin main
echo   git push -u origin backend frontend shared docs
pause
```

**Note:** If you already have a `git init` and commits, remove or comment out the `git init` and the `git add`/`git commit` blocks and keep only the branch and push commands.

---

## March 2026 release — staged commit + push (existing repo)

Use this when you already have **many modified files** and want **one clear commit** plus a **detailed narrative** (see [COMMIT_MANIFEST_2026-03-30.md](COMMIT_MANIFEST_2026-03-30.md) and [CHANGELOG_2026-03.md](CHANGELOG_2026-03.md)).

From **`skyline_booking/`** (quote the path if it contains an apostrophe):

```cmd
cd "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking"
git status
```

Review unstaged secrets: **never** `git add` `.env` or real API keys. `celerybeat-schedule` is ignored.

### Option A — Single release commit (recommended)

```bash
git add -A
git commit -F- << "EOF"
release: Stayline platform v3.1 — OAuth, CORS, migrations, Expo client

Summary:
- Backend: JWT + Google/Facebook OAuth, social pipeline, CORS/CSRF for Expo web/LAN,
  consolidated migrations and schema alignment, admin/door-locks/payments/rooms updates,
  seed_room_platform_demo for demo RoomPlatform amenities (Postgres sequence safe).
- Mobile: Expo Router app — room detail, reservations, OAuth services, admin/staff routes,
  i18n and shared store alignment.
- Docs: CHANGELOG_2026-03, COMMIT_MANIFEST_2026-03-30, README and DOCUMENTATION_MAP updates,
  Redis Windows guide, migration guide references.

Full file-area breakdown: docs/COMMIT_MANIFEST_2026-03-30.md
Upgrade steps: docs/CHANGELOG_2026-03.md
EOF
git push origin main
```

On **Windows CMD** (no heredoc), use a message file:

```cmd
git add -A
git commit -m "release: Stayline platform v3.1 — OAuth, CORS, migrations, Expo client" -m "See docs/COMMIT_MANIFEST_2026-03-30.md and docs/CHANGELOG_2026-03.md for details."
git push origin main
```

### Option B — Split commits (docs vs code)

```bash
git add docs/ README.md .gitignore .env.example
git commit -m "docs: changelog, commit manifest, README and documentation map (v3.1)"

git add backend/ mobile/ shared/ docker-compose.yml scripts/
git commit -m "feat: backend OAuth and schema alignment; Expo mobile and shared updates"
git push origin main
```

---

## April 2026 — OTA Booking.com + CardLock auto-sync (single release commit)

From **`skyline_booking/`**:

1. Review [COMMIT_MANIFEST_2026-04-14.md](COMMIT_MANIFEST_2026-04-14.md) (per-file explanations and Option B split commits).
2. Ensure Celery Beat WAL files are not tracked (see manifest “Before you commit”).
3. **One command** (uses the prepared message body):

   ```cmd
   push_to_github.bat
   ```

   Or manually:

   ```cmd
   git add -A
   git commit -F docs\COMMIT_BODY_OTA_2026.txt
   git push origin main
   ```

**Remote:** `https://github.com/sureshbarach2001/skyline-tours-booking-system.git`
