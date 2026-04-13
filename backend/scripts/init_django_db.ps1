# Stayline — create Django tables + seed demo data (FinalDB / ORM schema).
# Do NOT use this on a DB where you applied database/new_schema.sql (different tables).
#
# Usage (PowerShell, from repo):
#   cd skyline_booking\backend
#   ..\.venv\Scripts\Activate.ps1
#   ..\scripts\init_django_db.ps1
#
# Or run commands manually:
#   python manage.py migrate
#   python manage.py seed_data

$ErrorActionPreference = "Stop"
$ScriptsDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendRoot = (Resolve-Path (Join-Path $ScriptsDir "..")).Path
$VenvPython = Join-Path $BackendRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $VenvPython)) {
    Write-Host "Activate your venv first or create .venv; expected: $VenvPython"
    exit 1
}
Set-Location $BackendRoot
& $VenvPython manage.py migrate
if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "migrate failed. Database is in a bad split state if you mixed new_schema.sql with Django." -ForegroundColor Red
    Write-Host "Fix: psql -f scripts/wipe_public_schema.sql  then re-run this script." -ForegroundColor Yellow
    exit $LASTEXITCODE
}
& $VenvPython manage.py seed_data
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "Done. See docs/LOGIN_CREDENTIALS_AND_FLOW.txt for emails/passwords."
