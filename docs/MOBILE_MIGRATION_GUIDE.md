# Mobile Migration Guide — Skyline Tours

Why we use **React Native + Expo** as the client, what changed, what stayed the same, and the benefits. **The backend (Django API) is unchanged.**

---

## Why we migrated to React Native

- **Single codebase for iOS and Android** — One TypeScript/React codebase instead of separate native apps.
- **Faster iteration** — Expo and hot reload speed up development; OTA updates possible without app-store review for JS changes.
- **Shared logic** — Types, API client, validation, and state logic live in `shared/` and are reused; only UI and platform APIs stay in the app.
- **Aligned with mobile-first** — Guests book and manage stays on phones; a native-feel app is the primary client.

---

## What changed

| Area | Before | After |
|------|--------|--------|
| **Client** | Web frontend (e.g. Vite/React) or separate native apps | React Native + Expo mobile app as primary client |
| **Routing** | React Router (web) | Expo Router (file-based in `app/`) |
| **State** | Per-app (e.g. Redux/Context) | Zustand + React Query; auth/store in `shared/` with platform storage adapter |
| **API** | Axios/fetch in frontend | Same Axios in `shared/services`; mobile sets base URL and token getter |
| **Build** | Vite build / native IDE | Expo (Metro), EAS Build for iOS/Android |

---

## What stayed the same (backend)

- **Django 5.x** — No changes to framework or project layout.
- **REST API** — Same endpoints, auth (JWT), permissions, serializers.
- **PostgreSQL, Redis, Celery, Channels** — Unchanged.
- **API reference** — [API_REFERENCE.md](API_REFERENCE.md) still applies.
- **Backend docs** — [../backend/README.md](../backend/README.md) and app READMEs unchanged.

The mobile app consumes the **existing** API; no backend migration was required.

---

## Benefits

- **One backend, one mobile app** — Backend serves the mobile client only (or multiple clients with the same API).
- **Shared types and validation** — `shared/` keeps TypeScript types and Zod schemas in sync with API contracts.
- **Faster feature parity** — New API features can be used from the app by updating shared services and UI.
- **EAS and tooling** — Cloud builds, OTA updates, and Expo tooling simplify release and testing.

---

## Timeline (reference)

- **Phase 1:** Backend and API (unchanged).
- **Phase 2:** Shared package (`shared/`) — types, services, store, validators.
- **Phase 3:** React Native + Expo app — navigation, screens, UI library, auth flow.
- **Phase 4:** Documentation and config — READMEs, INSTALLATION_GUIDE, EAS, quick start.

Ongoing: Connect screens to real API, add offline/error handling, and production hardening.

---

## Related

- [../README.md](../README.md) — Project overview and quick start  
- [../mobile/README.md](../mobile/README.md) — Mobile setup and commands  
- [MOBILE_ARCHITECTURE.md](MOBILE_ARCHITECTURE.md) — Mobile architecture  
- [CODE_SHARING_GUIDE.md](CODE_SHARING_GUIDE.md) — Shared vs platform-specific code  
