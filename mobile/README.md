# Skyline Tours Mobile

React Native (Expo) mobile app for Skyline Tours room booking. Uses Expo Router for file-based routing, TypeScript, and a shared code package.

---

## Prerequisites

- **Node.js** 18+
- **npm** or **yarn**
- **Expo CLI**: `npm install -g expo-cli` (optional; `npx expo` works)
- **iOS**: Xcode (macOS only) for simulator and device builds
- **Android**: Android Studio with SDK and emulator
- **Shared package**: Build or link the `../shared` package (run `npm install` in `../shared` first)

---

## Setup

### 1. Install dependencies

From this directory (`skyline_booking/mobile`):

```bash
npm install
```

Install the shared package dependencies (required for `@shared` imports):

```bash
cd ../shared && npm install && cd ../mobile
```

### 2. Environment

```bash
cp .env.example .env
```

Edit `.env` and set:

- `EXPO_PUBLIC_API_URL` – Backend API base URL (e.g. `http://localhost:8000/api`). For a physical device, use your PC’s LAN IP (e.g. `http://192.168.1.10:8000/api`).
- `EXPO_PUBLIC_WS_URL` – WebSocket URL (e.g. `ws://localhost:8000/ws` or `ws://192.168.x.x:8000/ws` on device)
- `EXPO_PUBLIC_APP_SCHEME` – Deep link scheme (default `skyline`)
- Optionally: `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_FIREBASE_API_KEY`

**CORS:** The backend must list your web app origin in `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS`. `localhost` and `127.0.0.1` differ; include the port you use (e.g. **8081** for Expo web).

### 3. Start backend

Ensure the Django API is running (see [backend/README.md](../backend/README.md)) so the app can reach auth, rooms, and bookings.

### Admin dashboard — reservations & OTA

Staff users can open **Admin** in the app for reservations, system health, and door locks. Booking.com–sourced reservations show OTA fields when the backend has ingested them ([BOOKING_COM_SCRAPER_INTEGRATION.md](../docs/BOOKING_COM_SCRAPER_INTEGRATION.md)).

---

## Development

| Command | Description |
|--------|--------------|
| `npm start` | Start Expo dev server |
| `npm run android` | Run on Android emulator or device |
| `npm run ios` | Run on iOS simulator or device |
| `npm run web` | Run in web browser |

Use the Expo dev tools to open on a device (Expo Go) or simulator.

### Running on simulator / emulator

- **iOS (macOS only):** Install Xcode from the App Store. Run `npm run ios` or press `i` in the Expo dev server. Requires Xcode and an iOS simulator.
- **Android:** Install [Android Studio](https://developer.android.com/studio) and create an AVD (Android Virtual Device). Run `npm run android` or press `a` in the Expo dev server. Ensure `ANDROID_HOME` is set.

### Running on a physical device

1. Install **Expo Go** from the App Store (iOS) or Google Play (Android).
2. Start the dev server: `npx expo start`.
3. Scan the QR code with your phone (Camera on iOS, Expo Go on Android). Ensure the phone and computer are on the same Wi‑Fi network.
4. For Android, you may need to run `npx expo start --tunnel` if the device cannot reach your machine’s IP.

---

## Build

### EAS Build (Expo Application Services)

1. Install EAS CLI: `npm install -g eas-cli`
2. Log in: `eas login`
3. Configure the project in [Expo dashboard](https://expo.dev) and set `extra.eas.projectId` in `app.json`
4. Build:
   - **Development**: `eas build --profile development`
   - **Preview (internal)**: `eas build --profile preview`
   - **Production**: `eas build --profile production`

See [eas.json](eas.json) for profile details.

### Local builds

- **Android**: `npx expo run:android`
- **iOS**: `npx expo run:ios` (macOS with Xcode)

---

## Folder structure

```
mobile/
├── app/                    # Expo Router (file-based routes)
│   ├── _layout.tsx         # Root layout, providers
│   ├── index.tsx           # Entry redirect
│   ├── (auth)/             # Login, register, forgot-password
│   ├── (tabs)/             # Main tabs (Home, Rooms, Bookings, Profile)
│   ├── (rooms)/            # Room list and detail
│   ├── (booking)/          # Checkout, confirmation
│   └── (account)/          # Profile, bookings
├── src/
│   ├── components/         # UI library, AuthGuard, etc.
│   ├── navigation/        # Navigators, types, linking
│   ├── hooks/             # useAuth, useWebSocket
│   ├── store/             # Auth store (with SecureStore)
│   └── ...
├── assets/                # Images, fonts
├── app.json               # Expo config
├── eas.json               # EAS Build profiles
├── tsconfig.json          # TypeScript (strict, path aliases)
├── babel.config.js        # Babel (NativeWind, module-resolver, Reanimated)
├── tailwind.config.js     # Tailwind / NativeWind theme
├── metro.config.js        # Monorepo + shared package resolution
├── index.js               # Entry (registers Expo Router)
└── package.json
```

---

## Path aliases

- `@/*` → `./src/*`
- `@shared/*` → `../shared/*`

Configured in `tsconfig.json`, `babel.config.js`, and `metro.config.js`.

---

## Troubleshooting

See **[TROUBLESHOOTING.md](TROUBLESHOOTING.md)** for a longer checklist (Expo web, API errors, RTL, etc.).

### "Cannot find module '@shared/...'"

- Run `npm install` in `../shared`
- Ensure `metro.config.js` includes the monorepo root and `shared` in resolver

### "Cannot find module 'nativewind/preset'" or NativeWind errors

- If using NativeWind v2, ensure `nativewind/babel` is in `babel.config.js`
- If issues persist, you can remove the `nativewind/babel` plugin and use StyleSheet-only styling (see `src/components/ui/theme.ts`)

### Expo Go vs development build

- **Expo Go**: Use for quick testing; some native modules (e.g. custom native code) may not be available
- **Development build**: `eas build --profile development` for full native module support

### Clear cache

```bash
npx expo start -c
```

---

## Related

- [Skyline Tours README](../README.md) – Project overview
- [Shared package](../shared/README.md) – Types, services, store, validators; how to import and use from mobile
- [Backend API](../backend/README.md) – Django REST API (unchanged)
- [Code sharing guide](../docs/CODE_SHARING_GUIDE.md) – What goes in shared vs mobile
