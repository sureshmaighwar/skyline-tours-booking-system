# Mobile Quick Start — 5 Minutes

Get the Skyline Tours mobile app running with minimal steps. **Backend must be running** (Django on port 8000) for API calls to work.

---

## 1. Prerequisites

- **Node.js 18+** and **npm** installed.
- **Backend:** Django API running (`cd skyline_booking/backend && python manage.py runserver`). See [INSTALLATION_GUIDE.md](../INSTALLATION_GUIDE.md) if needed.

---

## 2. Commands (copy-paste)

From the project root (e.g. `skyline_booking/`):

```bash
# Install shared package (required for @shared imports)
cd shared && npm install && cd ..

# Install mobile app
cd mobile && npm install

# Copy env and set API URL
cp .env.example .env
# Edit .env: set EXPO_PUBLIC_API_URL=http://localhost:8000/api (and EXPO_PUBLIC_WS_URL if using WebSockets)

# Start Expo
npx expo start
```

---

## 3. First run

- **iOS simulator (macOS):** Press `i` in the terminal after `npx expo start`.
- **Android emulator:** Press `a` (requires Android Studio and an AVD).
- **Physical device:** Install **Expo Go** from the App Store / Play Store, then scan the QR code. Phone and computer must be on the same Wi‑Fi.

---

## 4. First build (optional)

For a development build (e.g. to use native modules not in Expo Go):

```bash
npm install -g eas-cli
eas login
cd skyline_booking/mobile
eas build --profile development
```

See [mobile/README.md](README.md#build) for preview and production profiles.

---

## 5. Common issues

| Issue | Fix |
|-------|-----|
| **Cannot find module '@shared/...'** | Run `npm install` in `skyline_booking/shared`. |
| **Network / API errors** | Ensure Django is running on port 8000 and `EXPO_PUBLIC_API_URL` in `mobile/.env` is correct. |
| **Expo Go won’t connect** | Use same Wi‑Fi; or run `npx expo start --tunnel`. |
| **Metro cache issues** | Run `npx expo start -c` to clear cache. |

Full troubleshooting: [mobile/README.md](README.md#troubleshooting).

---

*For full setup, env vars, and EAS: [mobile/README.md](README.md).*
