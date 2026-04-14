@echo off
REM One-shot Booking.com file ingest. Repo layout: skyline_booking/scripts/windows -> repo root is ..\..
setlocal
set "ROOT=%~dp0..\.."
set "BACKEND=%ROOT%\backend"
cd /d "%BACKEND%"
set "DJANGO_SETTINGS_MODULE=config.settings"

if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" manage.py sync_booking_com
) else (
  python manage.py sync_booking_com
)
exit /b %ERRORLEVEL%
