@echo off
REM One-shot CardLock MDB sync. Repo root: skyline_booking (two levels up from scripts\windows).
setlocal
set "ROOT=%~dp0..\.."
set "BACKEND=%ROOT%\backend"
cd /d "%BACKEND%"
set "DJANGO_SETTINGS_MODULE=config.settings"

if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" manage.py sync_cardlock_mdb
) else (
  python manage.py sync_cardlock_mdb
)
exit /b %ERRORLEVEL%
