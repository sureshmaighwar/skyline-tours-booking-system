@echo off
REM Build Skyline backend + db images and push to Docker Hub (sainsuresh)
REM Run from project root: skyline_booking\

setlocal
set "ROOT=%~dp0"
cd /d "%ROOT%"

echo ============================================
echo  Skyline Tours - Build and Push to Docker Hub
echo  Account: sainsuresh
echo ============================================
echo.

echo Step 1: Docker login (use your Docker Hub password or token)
docker login -u sainsuresh
if errorlevel 1 (
  echo Login failed. Exiting.
  pause
  exit /b 1
)
echo.

echo Step 2: Build backend image (sainsuresh/skyline-backend:latest)
docker build -t sainsuresh/skyline-backend:latest ./backend
if errorlevel 1 (
  echo Backend build failed.
  pause
  exit /b 1
)
echo.

echo Step 3: Build db image (sainsuresh/skyline-db:latest)
docker build -t sainsuresh/skyline-db:latest ./docker/db
if errorlevel 1 (
  echo DB build failed.
  pause
  exit /b 1
)
echo.

echo Step 4: Push to Docker Hub
docker push sainsuresh/skyline-backend:latest
docker push sainsuresh/skyline-db:latest
echo.

echo ============================================
echo  Done. To run using these images:
echo  docker compose -f docker-compose.hub.yml up -d
echo  docker compose -f docker-compose.hub.yml exec web python manage.py migrate --noinput
echo  docker compose -f docker-compose.hub.yml exec web python manage.py collectstatic --noinput
echo ============================================
pause
endlocal
