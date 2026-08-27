@echo off
REM Build Skyline backend + db + frontend images and push to Docker Hub.
REM Run from project root: skyline_booking\
REM Edit HUB_USER below if your Docker Hub namespace is not sainsuresh.

setlocal
set "HUB_USER=sainsuresh"
set "ROOT=%~dp0"
cd /d "%ROOT%"

echo ============================================
echo  Skyline Tours - Build and Push to Docker Hub
echo  Account: %HUB_USER%
echo ============================================
echo.

echo Step 1: Docker login (use your Docker Hub password or token)
docker login -u %HUB_USER%
if errorlevel 1 (
  echo Login failed. Exiting.
  pause
  exit /b 1
)
echo.

echo Step 2: Build backend image (%HUB_USER%/skyline-backend:latest)
docker build -t %HUB_USER%/skyline-backend:latest ./backend
if errorlevel 1 (
  echo Backend build failed.
  pause
  exit /b 1
)
echo.

echo Step 3: Build db image (%HUB_USER%/skyline-db:latest)
docker build -t %HUB_USER%/skyline-db:latest ./docker/db
if errorlevel 1 (
  echo DB build failed.
  pause
  exit /b 1
)
echo.

echo Step 4: Build frontend image (%HUB_USER%/skyline-frontend:latest)
REM Optional: set EXPO_PUBLIC_* for production before building, e.g.:
REM   set EXPO_PUBLIC_API_URL=https://api.example.com/api
REM   set EXPO_PUBLIC_WS_URL=wss://api.example.com/ws
REM   set EXPO_PUBLIC_WEB_URL=https://app.example.com
docker build -f docker/frontend/Dockerfile -t %HUB_USER%/skyline-frontend:latest .
if errorlevel 1 (
  echo Frontend build failed.
  pause
  exit /b 1
)
echo.

echo Step 5: Push to Docker Hub
docker push %HUB_USER%/skyline-backend:latest
docker push %HUB_USER%/skyline-db:latest
docker push %HUB_USER%/skyline-frontend:latest
echo.

echo ============================================
echo  Done. To run using these images:
echo  docker compose -f docker-compose.hub.yml up -d
echo  docker compose -f docker-compose.hub.yml exec web python manage.py migrate --noinput
echo  docker compose -f docker-compose.hub.yml exec web python manage.py collectstatic --noinput
echo ============================================
pause
endlocal
