# Shared — Skyline Tours

Reusable TypeScript code for **mobile** (and future web). No DOM; platform-agnostic storage via adapter.

---

## What code is shared

| Area | Contents |
|------|----------|
| **types** | `User`, `Room`, `Booking`, `Payment`, `DoorLock`, `APIResponse`, `PaginatedResponse` |
| **services** | `api` (axios + `setApiBaseUrl` / `setTokenGetter`), `auth`, `rooms`, `bookings`, `locks` |
| **store** | `createAuthStore`, `useAuthStore`, `useBookingStore`, `StorageAdapter` |
| **utils** | `formatDate`, `formatCurrency` (date-fns–based) |
| **validators** | Zod schemas: `loginSchema`, `registerSchema`, `passwordResetSchema`, `bookingSchema` |
| **constants** | `API_URLS`, `ERROR_MESSAGES`, config choices |

---

## How to import

From the **mobile** app (with path alias `@shared` or `@shared/*`):

```ts
import type { User, Room, Booking } from "@shared/types";
import { setApiBaseUrl, setTokenGetter } from "@shared/services/api";
import { login, getProfile, getRooms } from "@shared/services";
import { useAuthStore, useBookingStore } from "@shared/store";
import { loginSchema, registerSchema } from "@shared/validators";
import { formatDate, formatCurrency } from "@shared/utils";
import { API_URLS, ERROR_MESSAGES } from "@shared/constants";
```

Or from the package root: `import { ... } from "@skyline-tours/shared"` (when the workspace is configured).

---

## Platform-specific code guidelines

- **No DOM:** Do not use `window`, `document`, or browser-only APIs in shared code.
- **Storage:** Auth persistence is done via a `StorageAdapter` (e.g. Expo Secure Store in mobile). The app passes the adapter when creating the store.
- **HTTP:** The shared `api` client is configured by the app with `setApiBaseUrl()` and `setTokenGetter()` so the same code works in any environment.
- **Env:** Use `process.env.EXPO_PUBLIC_*` (or equivalent) in the app; shared code receives base URL and token getter from the app.

---

## Setup (required for IDE and build)

Install dependencies so TypeScript can resolve `axios`, `zod`, `date-fns`, and `zustand`:

```bash
cd skyline_booking/shared
npm install
```

Until this is run, the IDE may report "Cannot find module 'zod'", "Cannot find module 'axios'", etc.

---

## Structure

```
shared/
├── types/             # User, Room, Booking, Payment, DoorLock, APIResponse, PaginatedResponse
├── services/          # api (axios + interceptors), auth, rooms, bookings, locks
├── store/             # authStore (Zustand), bookingStore, StorageAdapter
├── utils/             # date, currency
├── validators/        # auth (Zod), booking (Zod)
├── constants/         # config (API_URLS, ERROR_MESSAGES, choices)
├── index.ts           # re-exports all
├── package.json
└── tsconfig.json
```

---

## Setup from mobile

1. **Set API base URL** (e.g. in app root or before first request):

```ts
import { setApiBaseUrl, setTokenGetter } from "@shared/services";
// or from "@skyline-tours/shared"

setApiBaseUrl(process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000/api");
setTokenGetter(() => useAuthStore.getState().token); // or your secure storage
```

2. **Optional: persist auth** — pass a storage adapter when creating the store:

```ts
import { createAuthStore } from "@shared/store";
import * as SecureStore from "expo-secure-store";

const storage = {
  getItem: async (k: string) => SecureStore.getItemAsync(k),
  setItem: async (k: string, v: string) => SecureStore.setItemAsync(k, v),
  removeItem: async (k: string) => SecureStore.deleteItemAsync(k),
};
export const useAuthStore = createAuthStore(storage);
```

Otherwise use the default `useAuthStore` (no persist).

---

## API reference (shared surface)

- **`setApiBaseUrl(url: string)`** — Set the API base URL for all requests.
- **`setTokenGetter(getter: () => string \| null \| Promise<...>)`** — Provide the current auth token for the `Authorization` header.
- **`createAuthStore(storage?: StorageAdapter)`** — Create Zustand auth store; optional persist via adapter.
- **Auth service:** `login`, `register`, `logout`, `getProfile`, `updateProfile`, `changePassword`, `requestPasswordReset`, `confirmPasswordReset`.
- **Rooms service:** `getRooms`, `getRoom`, `checkAvailability`.
- **Bookings service:** `getBookings`, `getBooking`, `createBooking`, `cancelBooking`.
- **Validators:** `loginSchema`, `registerSchema`, `passwordResetSchema`, `bookingSchema` (Zod).

Full backend API: [docs/API_REFERENCE.md](../docs/API_REFERENCE.md).

---

## Examples

**Login flow (in mobile):**

```ts
import { loginSchema } from "@shared/validators";
import { login } from "@shared/services";
import { useAuthStore } from "@/store/authStore"; // mobile store with SecureStore

const result = loginSchema.safeParse({ email, password });
if (!result.success) { /* show fieldErrors */ return; }
const { data } = await login(result.data);
useAuthStore.getState().login(data.user, data.access);
```

**Fetch rooms:**

```ts
import { getRooms } from "@shared/services";
const { data } = await getRooms({ page: 1, page_size: 10 });
```

---

## Build

```bash
cd shared
npm install
npm run build
```

Output: `dist/` (JS + `.d.ts`). `main` and `types` in package.json point to `dist/index.js` and `dist/index.d.ts`.

---

## Docs

- [API reference](../docs/API_REFERENCE.md) — Backend endpoints
- [Architecture](../docs/ARCHITECTURE.md) — System overview
