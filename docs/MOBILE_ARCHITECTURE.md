# Mobile App Architecture — Skyline Tours

Architecture of the React Native + Expo mobile app. **The backend (Django API) is unchanged** and documented in [ARCHITECTURE.md](ARCHITECTURE.md) and [API_REFERENCE.md](API_REFERENCE.md).

---

## 1. Overview

The mobile app is the primary client for guests: browse rooms, book, pay, and manage bookings. It communicates with the Django REST API over HTTP and optional WebSockets. State and types are shared with a `shared/` package where possible.

---

## 2. Navigation structure

- **Expo Router** (file-based) in `app/`.
- **Root:** `_layout.tsx` wraps the app with providers (QueryClient, SafeArea, Paper, ErrorBoundary) and `AppNavigator`, which performs auth-based redirects.
- **Entry:** `index.tsx` shows loading while `AppNavigator` redirects unauthenticated users to `/(auth)/login` and authenticated users to `/(tabs)`.
- **Auth stack** `(auth)/`: Login, Register, Forgot Password. No tabs; full-screen stack.
- **Main tabs** `(tabs)/`: Home, Rooms, Bookings, Profile. Bottom tab bar.
- **Rooms stack** `(rooms)/`: List, Room detail `[id]`.
- **Booking stack** `(booking)/`: Checkout (multi-step), Confirmation.
- **Account stack** `(account)/`: Profile, Bookings (with Upcoming/Completed/Cancelled tabs).

Deep linking uses scheme `skyline://` and paths such as `booking/:id`, `payment/:status`, `verify/:token` (see `src/navigation/LinkingConfig.ts`).

---

## 3. State management

- **Auth:** Zustand store (`createAuthStore`) with optional persistence via `StorageAdapter` (Expo Secure Store in mobile). Token is passed to the API layer via `setTokenGetter`.
- **Booking (current selection):** Zustand `useBookingStore` from shared (e.g. current room, dates).
- **Server state:** React Query for API data (rooms, bookings list, etc.) where applicable.
- **Local UI state:** React `useState` / `useReducer` in screens.

Auth state drives navigation: unauthenticated users are redirected to the auth stack; authenticated users hitting auth screens are redirected to tabs.

---

## 4. API integration

- **HTTP:** Axios instance in `shared/services/api.ts`. The app sets `setApiBaseUrl(EXPO_PUBLIC_API_URL)` and `setTokenGetter(() => token)` so every request includes the correct base URL and `Authorization` header.
- **Services used:** Auth (login, register, getProfile, password reset), Rooms (list, detail, availability), Bookings (list, create, cancel), Locks (status, unlock) from `shared/services`.
- **Errors:** 401 triggers logout/redirect; errors are surfaced via React Query or local state and can be shown with Toast/Alert.

---

## 5. Offline support strategy

- **Current:** The app assumes a live connection. Failed requests surface errors; no offline queue or sync yet.
- **Planned:** Cache room list and “My bookings” with React Query persistence; queue mutations (e.g. booking create) when offline and sync when back online; use `@react-native-community/netinfo` (already in deps) to show connectivity status and disable actions when offline if desired.

---

## 6. Security considerations

- **Secrets:** API base URL and optional Sentry/Firebase keys come from `EXPO_PUBLIC_*` env vars. No backend secrets in the app.
- **Tokens:** JWT access (and refresh if used) stored in Expo Secure Store; passed to API via `setTokenGetter`. Not stored in AsyncStorage or plain text.
- **HTTPS:** Production API and WebSocket URLs must use HTTPS/WSS.
- **Deep links:** Validate and sanitize incoming links (e.g. `booking/:id`, `verify/:token`) before navigation or API calls.

---

## Related

- [mobile/README.md](../mobile/README.md) — Setup and commands  
- [shared/README.md](../shared/README.md) — Shared types and services  
- [CODE_SHARING_GUIDE.md](CODE_SHARING_GUIDE.md) — What lives in shared vs mobile  
- [ARCHITECTURE.md](ARCHITECTURE.md) — Full system and backend
