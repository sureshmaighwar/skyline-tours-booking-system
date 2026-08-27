@echo off
setlocal EnableDelayedExpansion
REM Stayline auto-sync helper (Windows). Repo root = folder containing this scripts\ directory (skyline_booking).

set "SCRIPT_DIR=%~dp0"
set "REPO_ROOT=%SCRIPT_DIR%.."
set "BACKEND=%REPO_ROOT%\backend"
set "SCRAPER_OUT=%REPO_ROOT%\..\booking.com_scraping\output\bookings_state.json"

echo ============================================
echo Stayline auto-sync - setup checks
echo ============================================
echo BACKEND: %BACKEND%
echo.

if not exist "%BACKEND%\manage.py" (
  echo ERROR: manage.py not found at %BACKEND%
  exit /b 1
)

cd /d "%BACKEND%"

if exist ".venv\Scripts\activate.bat" (
  call .venv\Scripts\activate.bat
  echo Using .venv
) else (
  echo WARN: Create venv: python -m venv .venv
)

echo.
echo Installing dependencies...
python -m pip install -q -r requirements.txt
if errorlevel 1 goto :err

echo.
echo --- Merge into .env at repo root (skyline_booking\.env^) ---
type "%SCRIPT_DIR%auto_sync.env.snippet"
echo --- end snippet ---
echo.

echo Running migrations...
python manage.py migrate --noinput
if errorlevel 1 goto :err

echo.
if exist "%SCRAPER_OUT%" (
  echo OK: Scraper output found: %SCRAPER_OUT%
) else (
  echo NOTE: Scraper JSON not found - optional if using HTTP ingest only
)

echo.
echo pyodbc test (needs Microsoft Access Database Engine +64-bit Python match^):
python -c "import pyodbc; print('OK: pyodbc')" 2>nul || echo SKIP: pyodbc/driver not available

echo.
echo ============================================
echo Next steps
echo ============================================
echo 1. Edit .env at repo root
echo 2. Redis + celery worker + celery beat (see docs\AUTO_SYNC_QUICKSTART.md^)
echo 3. Or: powershell -ExecutionPolicy Bypass -File "%SCRIPT_DIR%windows\create_scheduled_tasks.ps1"
echo 4. Manual: python manage.py sync_booking_com
echo            python manage.py sync_cardlock_mdb
echo.
exit /b 0

:err
echo FAILED with errorlevel %errorlevel%
exit /b 1
