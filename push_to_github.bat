@echo off
REM Push skyline_booking to origin/main with the prepared commit message.
REM Run from Explorer (double-click) or CMD. Handles paths with apostrophes.
cd /d "%~dp0"

echo ============================================
echo Stayline — git add, commit, push
echo ============================================
git status -sb
echo.

git add -A
git status

echo.
git commit -F docs\COMMIT_BODY_OTA_2026.txt
if errorlevel 1 (
  echo.
  echo Commit skipped or failed ^(nothing to commit? fix conflicts?^).
  pause
  exit /b 1
)

echo.
git push origin main
if errorlevel 1 (
  echo Push failed — check network, credentials, or branch protection.
  pause
  exit /b 1
)

echo.
echo Done: pushed to origin/main
pause
