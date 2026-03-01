# Code Sharing Guide — Skyline Tours

What belongs in **shared/** vs **platform-specific** (mobile or future web), how to import, and how to test. **Backend is unchanged** and not part of this sharing.

---

## 1. What goes in shared/

| Category | Put in shared | Reason |
|----------|----------------|--------|
| **Types** | API entities: `User`, `Room`, `Booking`, `Payment`, `DoorLock`, `APIResponse`, `PaginatedResponse` | Same API contract for all clients |
| **API client** | Axios instance, `setApiBaseUrl`, `setTokenGetter`, interceptors | One client; config from app |
| **Services** | Auth, rooms, bookings, locks (functions calling the API) | Same endpoints and response shapes |
| **Stores (logic)** | Auth store factory `createAuthStore`, booking store | Same state shape; app provides storage adapter |
| **Validators** | Zod schemas for login, register, password reset, booking | Same validation rules |
| **Utils** | Date/currency formatting (date-fns–based), pure helpers | No platform deps |
| **Constants** | API URL keys, error messages, enums | Same across clients |

---

## 2. What stays platform-specific

| Category | Keep in mobile (or web) | Reason |
|----------|--------------------------|--------|
| **UI components** | Screens, buttons, inputs, navigation components | React Native vs DOM; different primitives |
| **Navigation** | Expo Router layouts, stack/tab config, deep link config | Routing is framework-specific |
| **Storage** | Expo Secure Store, AsyncStorage, or web localStorage | Different APIs; adapter is passed into shared store |
| **Env** | `process.env.EXPO_PUBLIC_*`, Vite `import.meta.env` | Build-time injection per platform |
| **Hooks** | `useAuth`, `useWebSocket` (if they touch RN or browser APIs) | May use platform APIs |
| **Assets** | Images, fonts, splash | Often different per platform |

---

## 3. Import conventions

- **From mobile:** Use path alias `@shared` or `@shared/*` (e.g. `@shared/types`, `@shared/services`). Configured in `tsconfig.json`, `babel.config.js`, and `metro.config.js`.
- **From shared:** Do not import from mobile or web. Shared code must not depend on `react-native`, `expo-*`, or DOM.
- **Package name:** The shared package can be referenced as `@skyline-tours/shared` in package.json if you publish or use a workspace; locally `@shared` is the alias.

---

## 4. Testing shared code

- **Unit tests:** Add a test runner (e.g. Jest) in `shared/` and test validators, utils, and pure service logic with mocked axios.
- **Types:** TypeScript in strict mode catches many contract issues; ensure `shared/` is built (`npm run build`) and that mobile uses the same types.
- **Integration:** E2E or integration tests run against the real API; they can live in mobile or a separate test suite and call the same shared services.

---

## 5. Version control

- **Monorepo:** Backend, mobile, and shared live in one repo. Changes to shared may affect mobile; run mobile tests after shared changes.
- **Breaking changes:** If you change a shared type or service signature, update all consumers (currently mobile) and document in CHANGELOG or commit message.
- **Dependencies:** Shared has its own `package.json` (axios, zod, date-fns, zustand). Mobile does not re-export shared’s dependencies; it resolves `@shared` via Metro and node_modules.

---

## Related

- [shared/README.md](../shared/README.md) — Setup, API reference, examples  
- [MOBILE_ARCHITECTURE.md](MOBILE_ARCHITECTURE.md) — Mobile app architecture  
- [mobile/README.md](../mobile/README.md) — Mobile setup and path aliases  
