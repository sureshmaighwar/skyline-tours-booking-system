# Skyline Tours Room Booking — Installation & Setup Guide

This guide walks you through installing and configuring everything needed to run the **Skyline Tours Room Booking System** on your machine. Follow the steps for your operating system.

---

## Table of Contents

1. [Prerequisites Overview](#1-prerequisites-overview)
2. [Python 3.11+ Installation](#2-python-311-installation)
3. [PostgreSQL 15+ Installation & Configuration](#3-postgresql-15-installation--configuration)
4. [Redis 7.x Installation & Setup](#4-redis-7x-installation--setup)
5. [Node.js 18+ and npm Installation](#5-nodejs-18-and-npm-installation)
6. [Virtual Environment Setup (venv)](#6-virtual-environment-setup-venv)
7. [Installing Dependencies](#7-installing-dependencies)
8. [Database Creation & Migrations](#8-database-creation--migrations)
9. [Environment Variables Setup](#9-environment-variables-setup)
10. [Running Development Servers](#10-running-development-servers)
11. [Running Celery Workers](#11-running-celery-workers)
12. [Docker Setup (Optional)](#12-docker-setup-optional)
13. [Troubleshooting](#13-troubleshooting)

---

## 1. Prerequisites Overview

You will need the following installed:

| Tool        | Minimum Version | Purpose                          |
|------------|------------------|----------------------------------|
| Python     | 3.11+            | Backend (Django)                 |
| PostgreSQL | 15+              | Database                         |
| Redis      | 7.x              | Cache, Celery broker, Channels   |
| Node.js    | 18+              | Mobile app (React Native, Expo)  |
| npm        | 9+ (with Node)   | Mobile package manager          |

**Optional:** Docker & Docker Compose — to run everything in containers.

---

## 2. Python 3.11+ Installation

Python runs the Django backend. Use the official installer or a version manager.

### Windows

1. Go to [python.org/downloads](https://www.python.org/downloads/) and download **Python 3.11** or **3.12** (Windows installer, 64-bit).
2. Run the installer. **Important:** Check **"Add Python to PATH"** at the bottom, then click **"Install Now"**.
3. Close and reopen your terminal. Verify: `python --version`, `pip --version`.

### macOS / Linux

Use official installer or Homebrew (`brew install python@3.11`) / apt (`sudo apt install python3.11 python3.11-venv python3-pip`).

---

## 3. PostgreSQL 15+ Installation & Configuration

Install PostgreSQL from [postgresql.org](https://www.postgresql.org/download/). Create the application database and user (e.g. `skyline_booking` / `postgres` or custom user). See [DATABASE_SETUP.md](DATABASE_SETUP.md) for credentials and `.env` mapping.

---

## 4. Redis 7.x Installation & Setup

- **Windows:** WSL2 (`sudo apt install redis-server`), Memurai, or Docker. See [backend/docs/REDIS_SETUP_GUIDE.md](../backend/docs/REDIS_SETUP_GUIDE.md).
- **macOS:** `brew install redis && brew services start redis`
- **Linux:** `sudo apt install redis-server && sudo systemctl start redis-server`

Verify: `redis-cli ping` → `PONG`. Optional: set `USE_LOCAL_CACHE=1` in `.env` to run without Redis (in-memory cache).

---

## 5. Node.js 18+ and npm Installation

Download LTS from [nodejs.org](https://nodejs.org/). Verify: `node --version`, `npm --version`.

---

## 6. Virtual Environment Setup (venv)

```bash
cd path/to/skyline_booking/backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
```

---

## 7. Installing Dependencies

**Backend:** From `skyline_booking/backend` with venv active: `pip install -r requirements.txt`

**Mobile:** From `skyline_booking/mobile`: `npm install`. From `skyline_booking/shared`: `npm install`. Copy `mobile/.env.example` to `mobile/.env` and set `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WS_URL`. See [../mobile/README.md](../mobile/README.md) and [../mobile/QUICK_START.md](../mobile/QUICK_START.md).

---

## 8. Database Creation & Migrations

Ensure `.env` has correct `POSTGRES_*` (see [DATABASE_SETUP.md](DATABASE_SETUP.md)). From `skyline_booking/backend`:

```bash
python manage.py migrate
python manage.py createsuperuser   # optional
```

---

## 9. Environment Variables Setup

Copy `.env.example` to `.env` in **project root** (`skyline_booking/`). Set `DJANGO_SECRET_KEY`, `POSTGRES_*`, `REDIS_URL`, `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND`, `CORS_ALLOWED_ORIGINS`. Backend loads `.env` from project root via `python-dotenv`.

---

## 10. Running Development Servers

**Terminal 1 — Django:** From `skyline_booking/backend`, venv active: `python manage.py runserver` → http://127.0.0.1:8000/

**Terminal 2 — Mobile:** From `skyline_booking/mobile`: `npx expo start` → press `i` (iOS) or `a` (Android).

---

## 11. Running Celery Workers

Redis running. From `skyline_booking/backend`: `celery -A config worker -l info` (Windows: add `-P solo`). Optional: `celery -A config beat -l info` for scheduled tasks.

---

## 12. Docker Setup (Optional)

From `skyline_booking/`: `cp .env.example .env`, then `docker compose up -d`. See project `docker-compose.yml`.

---

## 13. Troubleshooting

- **PostgreSQL connection refused:** Ensure PostgreSQL is running; check `POSTGRES_*` in `.env`. See [DATABASE_SETUP.md](DATABASE_SETUP.md).
- **Redis connection refused:** Start Redis or set `USE_LOCAL_CACHE=1` in `.env`. See [backend/docs/REDIS_SETUP_GUIDE.md](../backend/docs/REDIS_SETUP_GUIDE.md).
- **Celery:** Use Redis URL in `CELERY_BROKER_URL`; on Windows use `-P solo`.
- **Mobile @shared:** Run `npm install` in `skyline_booking/shared`. See [../mobile/README.md](../mobile/README.md).

---

*For project structure and overview, see [README.md](../README.md) and [DOCUMENTATION_MAP.md](DOCUMENTATION_MAP.md).*
