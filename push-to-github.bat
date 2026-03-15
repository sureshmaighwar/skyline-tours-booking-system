@echo off
cd /d "%~dp0"
echo === Git status (before) ===
git status
echo.
echo === Staging all files ===
git add -A
echo.
echo === Git status (after add) ===
git status
echo.
echo === Committing with detailed message ===
git commit -m "chore: full project sync — backend, mobile, shared, docs, Docker, CI" -m "Project: Skyline Tours Room Booking (Stayline) — full-stack reservation system.

Backend (Django 5 + DRF): accounts (JWT, throttling, serializers, DOB), admin (dashboard, stats, bookings/rooms/customers/employees CRUD, reports, system health, settings), bookings, rooms (types, amenities, availability, migrations), door_locks, payments (webhooks), maintenance, contact (form, FAQs), core (validators, throttling), emails (templates, Celery tasks). Config: settings, urls, health, metrics.

Mobile (React Native + Expo): Expo Router (tabs, auth, account, booking, rooms, admin). Screens: home, rooms, bookings, profile, about, contact, wishlist, settings, verify-email, reset-password, terms; admin dashboard and system-health. i18n (en, ar, ur), RTL. Components: UI kit, admin, contact, home, layout, room-detail. Services: api, auth, rooms, bookings, admin, contact, payment, profile. Stores: auth, booking, language, payment, permissions, rooms, ui, wishlist. NativeWind/tailwind, theme, design system.

Shared: TypeScript types, services, store, validators (Zod).

Docs: COMPLETE_PROJECT_GUIDE, ADMIN_GUIDE, API_REFERENCE, ARCHITECTURE, INSTALLATION_GUIDE, DATABASE_SETUP, MOBILE_ARCHITECTURE, DEPLOYMENT, BACKUP_RESTORE, MONITORING, DOCKER_HUB guides, ANALYSIS_AND_VALIDATION_GUIDE, DOCUMENTATION_MAP, README.

Config/DevOps: .env.example, docker-compose (dev, prod, hub), Dockerfile, .dockerignore, GitHub Actions, nginx, scripts."
if errorlevel 1 (
  echo No changes to commit or commit failed. Pushing existing commits...
) else (
  echo Commit succeeded.
)
echo.
echo === Pushing to origin main ===
git push -u origin main
echo.
pause
