# Changelog — March 2026

This release aligns the **Stayline / Skyline Tours** room booking stack across **Django**, **PostgreSQL**, **Redis**, **Celery**, and the **Expo (React Native)** client. Use it with the [commit manifest](COMMIT_MANIFEST_2026-03-30.md) for a file- and module-level map.

---

## Highlights

### Backend

- **Authentication:** JWT flows retained; **Google / Facebook OAuth** (token verification, `social_django` integration) with `User.auth_provider`, pipeline, and audit-friendly views. OAuth API endpoints use open authentication where appropriate to avoid CSRF/session issues on mobile token POSTs.
- **CORS / CSRF:** `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` documented for **Expo web** (`localhost` vs `127.0.0.1`, port `8081`). Settings include **LAN-friendly regex** for device testing when not using `CORS_ALLOW_ALL_ORIGINS`.
- **Schema / migrations:** Consolidated migration history with **database column alignment** migrations for apps that must match existing PostgreSQL schemas (see `backend/docs/MIGRATION_GUIDE.md`).
- **Core:** Audit logging, caching helpers, custom authentication/permissions, password hashers, and middleware where applicable.
- **Bookings / rooms / payments / door locks / maintenance:** Serializer and view updates, filters, WebSocket-related signals, admin and integration endpoints (e.g. door lock card sync, admin health).
- **Demo data:** Management command `seed_room_platform_demo` attaches demo **RoomPlatform** flags (Wi‑Fi, TV, balcony, etc.) per room; resilient to **PostgreSQL sequence drift** on `platforms.id` (see command docstring).

### Mobile (Expo)

- **Rooms & booking UX:** Room detail (gallery, amenities, availability calendar), reservation/guest booking services, and navigation aligned with the API.
- **Auth:** OAuth service integration; auth store and hydration patterns.
- **Admin / staff:** Expanded admin routes (door locks, maintenance, reservations, staff, user types, etc.) and UI components.
- **Web:** Tailwind/web styling hooks, troubleshooting for web builds.

### Documentation & tooling

- Root and nested **README** updates, **documentation map**, **Redis on Windows** guide, **migration guide**, **troubleshooting** for mobile.
- Optional **Windows dev** script under `scripts/`.

---

## Upgrade notes

1. Copy `.env.example` → `.env` (root) and `mobile/.env.example` → `mobile/.env`; set **OAuth** client IDs/secrets and **CORS** origins to match how you open the app (including `http://127.0.0.1:8081` if used).
2. Run **`python manage.py migrate`** from `backend/` after pulling.
3. For demo amenities on existing rooms: **`python manage.py seed_room_platform_demo`**.
4. If PostgreSQL sequences were ever out of sync, the seed command attempts to **resync** `platforms_id_seq`; see `seed_room_platform_demo` implementation.

---

## References

| Topic | Document |
|--------|-----------|
| Full doc index | [DOCUMENTATION_MAP.md](DOCUMENTATION_MAP.md) |
| File-level change list | [COMMIT_MANIFEST_2026-03-30.md](COMMIT_MANIFEST_2026-03-30.md) |
| DB migration strategy | [../backend/docs/MIGRATION_GUIDE.md](../backend/docs/MIGRATION_GUIDE.md) |
| Redis (Windows) | [REDIS_SETUP_WINDOWS.md](REDIS_SETUP_WINDOWS.md) |
| Git workflow | [GIT_PUSH_GUIDE.md](GIT_PUSH_GUIDE.md) |
