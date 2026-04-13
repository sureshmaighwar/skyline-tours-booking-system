@echo off
setlocal EnableExtensions
title Skyline Room Booking - Windows dev (Django + Celery solo + Beat)

REM Repo layout: skyline_booking/scripts/this file -> skyline_booking/backend/
set "ROOT=%~dp0.."
set "BACKEND=%ROOT%\backend"

cd /d "%BACKEND%" || (
  echo [ERROR] Backend folder not found: %BACKEND%
  pause
  exit /b 1
)

if not exist ".venv\Scripts\activate.bat" (
  echo [ERROR] Python venv missing. From backend folder run:  python -m venv .venv
  echo Then:  .venv\Scripts\activate  ^&^& pip install -r requirements.txt
  pause
  exit /b 1
)

echo Starting Redis via Docker Compose ^(if docker-compose.yml exists at repo root^)...
pushd "%ROOT%"
docker compose up -d redis 2>nul
if errorlevel 1 (
  echo Docker Compose not available or redis service missing - ensure Redis is on localhost:6379
)
popd

echo.
echo Launching three windows: Django runserver, Celery worker ^(solo pool^), Celery beat.
echo Worker uses --pool=solo because prefork/billiard is unreliable on Windows.
echo.

start "Skyline Django" cmd /k "cd /d \"%BACKEND%\" && call .venv\Scripts\activate.bat && python manage.py runserver"
start "Skyline Celery worker" cmd /k "cd /d \"%BACKEND%\" && call .venv\Scripts\activate.bat && celery -A config worker -l info --pool=solo"
start "Skyline Celery beat" cmd /k "cd /d \"%BACKEND%\" && call .venv\Scripts\activate.bat && celery -A config beat -l info --scheduler django_celery_beat.schedulers:DatabaseScheduler"

echo Done. Close each window to stop that process.
pause
