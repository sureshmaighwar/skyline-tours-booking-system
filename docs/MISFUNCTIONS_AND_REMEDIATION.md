# Known Misfunctions and Remediation

**Audience:** developers, DevOps, and anyone debugging production (web, mobile, or API).

**Scope:** This document describes **classes of failures** observed or inferred in the Stayline / Skyline room-booking stack (Django API + Expo React Native client), their **typical causes**, and **remediation** (application code vs infrastructure). It is not an exhaustive line-by-line audit of every file.

**Related docs:**

- [BACKEND_AND_FRONTEND_LIVE_DEPLOY.md](BACKEND_AND_FRONTEND_LIVE_DEPLOY.md) — Expo web + API split, env, deploy flow  
- [MOBILE_ARCHITECTURE.md](MOBILE_ARCHITECTURE.md) — navigation, state, API  
- [ANALYSIS_AND_VALIDATION_GUIDE.md](ANALYSIS_AND_VALIDATION_GUIDE.md) — validation checklist  
- [mobile/docs/FRONTEND_TROUBLESHOOTING.md](../mobile/docs/FRONTEND_TROUBLESHOOTING.md) — React #185, web exports, React Query  

---

## 1. Terminology

| Term | Meaning |
|------|---------|
| **Misfunction** | User-visible or operator-visible incorrect behaviour: crashes, blank screens, wrong navigation, failed API calls, noisy logs. |
| **Root cause** | The underlying defect (code, config, or environment). |
| **Remediation** | Fix or workaround applied in repo code and/or server configuration. |

---

## 2. Web production: white screen and failed JavaScript loads

### Symptoms

- Blank white page after deploy or refresh.  
- Browser console: failed load for `/_expo/static/js/web/index-*.js` (or similar hashed bundle).  
- Network tab: request returns **404**, or **200** with **HTML** body (wrong MIME / SPA fallback).

### Typical causes

1. **Stale or partial deploy:** `index.html` references a new hashed filename, but the corresponding file was not uploaded or was overwritten incompletely.  
2. **Nginx (or reverse proxy) misconfiguration:** `try_files` sends all unknown paths to `index.html`, so requests for real static assets under `/_expo/static/` return HTML instead of JavaScript.  
3. **Single server block** serving only the Django API without a dedicated **document root** for the Expo web `dist` output.

### Remediation (operations)

- Run a full web build (e.g. `npm run web:build` in `mobile/`) and deploy the **entire** output directory atomically (rsync with delete, or versioned release folder + symlink swap).  
- Configure Nginx so that `/_expo/static/` (and other static prefixes) resolve to files on disk with **`try_files $uri =404`** (or equivalent), and only then fall back to `index.html` for true SPA routes.  
- Keep **API** and **static web** routing explicit: API under `/api/` (or your chosen prefix), static assets under `/_expo/static/` and root for `index.html`.

### Remediation (application)

None for a pure deploy mismatch; the fix is **build + hosting**.

---

## 3. React error #185 and unstable admin routes (e.g. `/reservations`)

### Symptoms

- React throws **Minified error #185** (in production builds often shown only as a number).  
- Navigation loops, duplicate redirects, or broken state on **admin** URLs, especially when the URL is a **bare path** (e.g. `/reservations`) vs grouped segments in Expo Router.

### Typical causes

1. **Catch-all or fallback routes** competing with a specific screen.  
2. **`useSegments()`** and linking config disagreeing with **`window.location.pathname`** on web.  
3. **Unstable dependencies** in `useEffect` / navigation hooks (e.g. object identity in dependency arrays) causing repeated `router.replace` calls.

### Remediation (application)

- Explicit branches for admin paths such as `/reservations` and `/reservations/:id`.  
- Exclude known admin segments from generic catch-all handling.  
- Stable `queryKey` / memoized filter props where lists refetch aggressively.  
- Align **linking config** with production URLs (e.g. `(admin)/reservations` → `reservations`).  

See [mobile/docs/FRONTEND_TROUBLESHOOTING.md](../mobile/docs/FRONTEND_TROUBLESHOOTING.md).

---

## 4. `getDrawerWidth is not a function` (web drawer)

### Symptoms

- Runtime error on web when opening navigation drawer.  
- Message: **`getDrawerWidth is not a function`**.

### Typical causes

- A **`.web.tsx`** (or web-only code path) imports a function from a shared style module that was **never exported** or was renamed on native-only paths.

### Remediation (application)

- Export **`getDrawerWidth`** (or equivalent) from the shared responsive / layout module and keep the API identical across platforms, or guard the web import with a local fallback.

---

## 5. Reanimated on web: `transform` / `extractTransformFromStyle`

### Symptoms

- Crash on some browsers when entering a screen that uses **layout / entering** animations.  
- Stack traces mentioning **`extractTransformFromStyle`** or undefined **`transform`**.

### Typical causes

- **react-native-reanimated** entering/exiting layout animations are **less reliable on web** than on iOS/Android; style objects may not match what the web runtime expects.

### Remediation (application)

- On **`Platform.OS === "web"`**, skip or simplify entering/exiting builders; use simpler opacity/transform or CSS-friendly paths.  
- Prefer feature flags per component (e.g. `FadeInView`) rather than global reanimated upgrades until behaviour is verified.

---

## 6. Logout returns HTTP 400

### Symptoms

- `POST /auth/logout/` (or equivalent) returns **400** when the user taps logout.  
- Session may still clear locally, but console shows errors.

### Typical causes

- Client sends a **refresh token** that is **malformed**, **revoked**, or **expired**; server rejects the body while the UI still attempts a full server-side logout.

### Remediation (application)

- Before calling the logout endpoint, validate that the refresh token **looks like a JWT** and that **`exp`** is not in the past; if invalid, **skip** the server call and clear local storage / store only.

---

## 7. Third-party images, cookies, and console noise

### Symptoms

- Warnings about **cross-origin** images, **cookies**, or **ORB** (Opaque Response Blocking) for room images.  
- Broken thumbnails when image URLs point to arbitrary external hosts.

### Typical causes

- Room or catalog data includes **image URLs** from domains you do not control (e.g. scraped or pasted links). Browsers treat these strictly on web.

### Remediation (application)

- Maintain an **allowlist** of trusted image hosts; resolve room images through a helper that filters or replaces untrusted URLs with a **placeholder**.  
- Prefer **same-origin** or CDN URLs after backend ingestion.

---

## 8. Auth state out of sync after `setUser` / `setToken`

### Symptoms

- UI still shows “logged out” or wrong role after login or token refresh.  
- Guards redirect incorrectly.

### Typical causes

- Store updates **token** or **user** without recomputing derived flags such as **`isAuthenticated`**.

### Remediation (application)

- Recompute **`isAuthenticated`** (and any role-derived flags) whenever **user** or **token** changes in the auth store.

---

## 9. Redis / Celery unreachable (backend)

### Symptoms

- Tasks never run, booking emails delayed, health checks failing.  
- Logs: connection refused to Redis, broker errors.

### Typical causes

- **`REDIS_URL` / `CELERY_BROKER_URL`** wrong, firewall blocking, or Redis process down.  
- Docker Compose service name mismatch between containers.

### Remediation (infrastructure)

- Fix Redis availability, URLs, and worker processes per [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md) and [OPERATIONS_AND_CI_CD.md](OPERATIONS_AND_CI_CD.md).  
- This is **not** fixable by mobile-only changes.

---

## 10. Type safety gaps (`as any`)

### Symptoms

- Runtime errors in API layers or navigation where TypeScript would have caught a wrong shape or path.  
- Refactors break callers silently.

### Typical causes

- Heavy use of **`as any`** in services and screens (especially admin and rooms services) to appease the compiler.

### Remediation (long-term)

- Replace **`as any`** with narrow types, generated OpenAPI types, or shared DTOs from `shared/`.  
- Prioritise **`admin.service.ts`**, **`rooms.service.ts`**, and auth flows first.

---

## 11. Secrets and environment files

### Misfunction risk

- Accidental commit of **`.env`** to Git, or production secrets in client bundles.

### Remediation

- Keep **`.env`** out of version control; use **`.env.example`** only for keys without real secrets.  
- Never document real production secrets inside this repository.

---

## 12. Quick verification checklist (after a deploy)

| Check | Action |
|-------|--------|
| Static JS | Open DevTools → Network → reload; confirm `index-*.js` returns **200** and **Content-Type: application/javascript** (or similar). |
| API | Hit health or a simple authenticated endpoint from the same origin policy you use in production. |
| Admin web | Open `/reservations` (or your admin base) directly; no redirect loop, no #185. |
| Logout | Logout with fresh session and with near-expired refresh; no unexpected 400 spam if skip-logic is in place. |
| Workers | Confirm Celery worker and Redis respond on the server. |

---

## 13. Document maintenance

When you fix a **new class** of production bug, add a short row to **Section 2–12** (symptom → cause → remediation) and link the PR or commit. Keep this file factual and avoid duplicating full API lists (use [API_REFERENCE.md](API_REFERENCE.md) instead).

**Last updated:** May 2026 (Deployment `skyline_booking` tree).
