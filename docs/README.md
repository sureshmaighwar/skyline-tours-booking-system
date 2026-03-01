# Skyline Tours — Documentation Index

This folder contains technical documentation for the **Skyline Tours Room Booking System**.

---

## Central docs (this folder)

| Document | Description |
|----------|-------------|
| [DOCUMENTATION_MAP.md](DOCUMENTATION_MAP.md) | **Start here** — where to find each doc (single reference) |
| [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) | Module-by-module analysis: backend config & apps, mobile, shared |
| [FILE_STRUCTURE.md](FILE_STRUCTURE.md) | Complete project file tree and URL mount points |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System architecture, data flow, tech stack |
| [API_REFERENCE.md](API_REFERENCE.md) | REST API endpoints reference |
| [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md) | Step-by-step installation (backend + mobile, Docker, troubleshooting) |
| [DATABASE_SETUP.md](DATABASE_SETUP.md) | Database creation and Django migrations |
| [MOBILE_ARCHITECTURE.md](MOBILE_ARCHITECTURE.md) | Mobile app: navigation, state, API, offline, security |
| [MOBILE_MIGRATION_GUIDE.md](MOBILE_MIGRATION_GUIDE.md) | Why React Native, what changed, what stayed same |
| [CODE_SHARING_GUIDE.md](CODE_SHARING_GUIDE.md) | Shared vs platform-specific code; imports; testing |
| [editor/README.md](editor/README.md) | Editor/Cursor-related exports (optional) |

---

## Project root

- [README.md](../README.md) — Project overview and quick start

---

## Backend

- [backend/README.md](../backend/README.md) — Django apps, commands, environment
- [backend/apps/README.md](../backend/apps/README.md) — All apps overview
- **backend/docs/** — [API_TESTING_THUNDER_CLIENT.md](../backend/docs/API_TESTING_THUNDER_CLIENT.md), [REDIS_SETUP_GUIDE.md](../backend/docs/REDIS_SETUP_GUIDE.md), [STAFF_ACCOUNTS_GUIDE.md](../backend/docs/STAFF_ACCOUNTS_GUIDE.md), [TESTING.md](../backend/docs/TESTING.md), [SECURITY_CHECKLIST.md](../backend/docs/SECURITY_CHECKLIST.md), [EMAIL_NOTIFICATIONS.md](../backend/docs/EMAIL_NOTIFICATIONS.md), [WEBSOCKET_API.md](../backend/docs/WEBSOCKET_API.md)
- Each app: `backend/apps/<app>/README.md`

---

## Mobile & shared

- [mobile/README.md](../mobile/README.md) — React Native + Expo setup, EAS build, troubleshooting
- [mobile/QUICK_START.md](../mobile/QUICK_START.md) — 5-minute mobile setup
- [shared/README.md](../shared/README.md) — Shared types, services, store, validators
