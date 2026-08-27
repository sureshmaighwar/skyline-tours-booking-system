# Run from PowerShell:  cd skyline_booking ; .\scripts\release-git-commits.ps1
# Creates several commits with detailed messages. Then run: git push -u origin HEAD
# If .env.development contains real secrets, unstage before push: git restore --staged .env.development

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# PSScriptRoot = .../skyline_booking/scripts  ->  repo root = .../skyline_booking
$root = Split-Path $PSScriptRoot -Parent
if (-not (Test-Path -LiteralPath (Join-Path $root ".git"))) {
  throw ("No .git in " + $root + " - run this script from skyline_booking (scripts folder must be inside repo).")
}
Set-Location -LiteralPath $root
Write-Host "Repo root: $root"

function Commit-Message {
  param([Parameter(Mandatory = $true)][string]$Text)
  $tmp = New-TemporaryFile
  try {
    $utf8NoBom = New-Object System.Text.UTF8Encoding $false
    [System.IO.File]::WriteAllText($tmp, $Text, $utf8NoBom)
    git commit -F $tmp
    if ($LASTEXITCODE -ne 0) { throw "git commit failed" }
  }
  finally {
    Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
  }
}

# --- 1: Ignore temp backend artifacts ---
git add .gitignore
Commit-Message @'
chore(git): ignore temp OTA script and phone normalization report

- backend/_tmp_check_ota.py: local one-off check (not for repo)
- backend/phone_normalization_report.json: generated report from phone migration tooling
'@

# --- 2: Docker Hub, frontend static image, CI ---
git add .dockerignore `
  docker/frontend/ `
  docker-compose.hub.yml `
  build-and-push-dockerhub.cmd `
  docker/db/Dockerfile `
  backend/Dockerfile `
  .github/workflows/docker-hub-publish.yml `
  .github/workflows/backend-test.yml `
  .github/workflows/deploy-production.yml `
  .github/workflows/deploy-staging.yml

Commit-Message @'
ci(docker): Hub images, Expo web frontend, compose and workflows

- docker/frontend: multi-stage Node (expo export -p web) + nginx; EXPO_PLATFORM=web for NativeWind
- .dockerignore: allow mobile/shared for frontend build; exclude heavy node_modules/dist
- docker-compose.hub.yml: frontend service on 8080; sainsuresh/* images
- build-and-push-dockerhub.cmd: build/push backend, db, frontend
- docker/db/Dockerfile, backend/Dockerfile: align with deploy pipelines
- docker-hub-publish.yml: manual workflow for three images
- backend-test / deploy-*: workflow updates for CI/CD consistency
'@

# --- 3: Backend application code ---
git add backend/config/settings.py `
  backend/requirements.txt `
  backend/README.md `
  backend/database/new_schema.sql `
  backend/docs/Database/FinalDB.sql `
  backend/apps/accounts/ `
  backend/apps/admin/ `
  backend/apps/bookings/ `
  backend/apps/door_locks/ `
  backend/apps/maintenance/ `
  backend/apps/rooms/ `
  backend/scripts/

Commit-Message @'
feat(backend): OTA Booking.com, imports, door locks, rooms, admin, accounts

Bookings / OTA:
- ota_booking_com ingest and related logic; XLS/Excel import commands and helpers
- booking_xls_import, management commands (import_booking_com_*), scripts/import_booking_com_complete.py

Accounts:
- phone normalization (E164), migrations, normalize_phone_numbers command, tests

Door locks:
- CardLock MDB poll/display, admin views, serializers, migration 0003 metadata, cardlock_room_sync

Rooms / maintenance:
- views, serializers, tests, featured index migration, rooms management commands, id sequence fix

Admin API:
- filters, serializers, urls, views

Config / DB:
- settings.py, requirements.txt; new_schema.sql and FinalDB.sql updates
'@

# --- 4: Mobile app ---
git add mobile/

Commit-Message @'
feat(mobile): admin UX, reservations, door locks, home, i18n, API clients

- Screens: account, admin (reservations, rooms, door-locks, reports, staff, users), tabs/home, rooms, dashboard
- Components: admin columns/modals/reports, home sections, layout, UI (Input, RoomCard, etc.)
- Services: api, auth, admin, door-locks, guest-booking, oauth, rooms
- i18n: en/ar/ur; types, hooks (reservations/filters), utilities (CSV export, E164 display)
- package.json / lockfile; tsconfig
'@

# --- 5: Docs and env examples ---
git add docs/ `
  .env.example `
  .env.development `
  scripts/release-git-commits.ps1

Commit-Message @'
docs: Docker Hub, auto-sync, operations, Booking.com XLS, Redis, door locks

- DOCKER_HUB_BUILD_PUSH.md: frontend image, troubleshooting (Babel/NativeWind)
- AUTO_SYNC_QUICKSTART.md: live deployment flow for Booking.com + CardLock
- OPERATIONS_AND_CI_CD.md, BOOKING_COM_XLS_IMPORT.md, DOCUMENTATION_MAP, README, REDIS, DOOR_LOCK
- .env.example / .env.development: documented variables for dev and integrations
- scripts/release-git-commits.ps1: helper to create logical commits (run locally)
'@

# --- Anything left ---
$remaining = git status --porcelain
if ($remaining) {
  Write-Host "Staging remaining changes..."
  git add -A
  git reset HEAD -- backend/_tmp_check_ota.py backend/phone_normalization_report.json 2>$null
  $still = git diff --cached --name-only
  if ($still) {
    Commit-Message @'
chore: remaining tracked changes

Review: git log -1 -p. If this commit includes secrets, reset and fix before push.
'@
  }
}

Write-Host ""
Write-Host "Done. Last commits:"
git log --oneline -8
Write-Host ""
Write-Host "Push with: git push -u origin $(git branch --show-current)"
