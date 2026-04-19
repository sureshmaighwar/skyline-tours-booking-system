# Mobile app troubleshooting

## `npm run iso:clear` — Missing script

**Cause:** Typo — the script is **`ios:clear`** (letter **i**), not `iso`.

**Fix:**

```bash
npm run ios:clear
```

Same as `npx expo start --ios --clear`. Alias `iso:clear` is provided in `package.json` for convenience.

## Android: `Error: The system cannot find the path specified` (cross-spawn / ENOENT)

**Common causes:**

1. **`adb` not on PATH** — Install [Android Studio](https://developer.android.com/studio), open SDK Manager, install **Android SDK Platform-Tools**. Add the `platform-tools` folder (contains `adb.exe`) to your user **PATH**. Example: `%LOCALAPPDATA%\Android\Sdk\platform-tools`.
2. **No Java on PATH** — Android tooling needs a JDK (e.g. 17). Point **JAVA_HOME** at Android Studio’s bundled JBR or install Temurin 17.
3. **Apostrophe in the project path** (`Project's`) — Some Node/Android spawn calls break on Windows. **Workaround:** map a drive without an apostrophe, then work from there:

   ```bat
   subst K: "E:\Project's\Sky-Line-Tours\Room-Booking"
   cd /d K:\skyline_booking\mobile
   npm run android
   ```

`npm run android` runs `scripts/run-expo-android.cjs`: it warns if `adb` / `java` are missing or the path contains `'`, prepends default SDK `platform-tools` to `PATH` when `adb.exe` exists there, and sets **`EXPO_OFFLINE=1`** so Expo does not call the API for native-module version checks (avoids intermittent `TypeError: Cannot read properties of undefined (reading 'bodyStream')` when the network or proxy breaks that fetch). To allow online checks again: `set EXPO_OFFLINE=0` (cmd) before `npm run android`, or `cross-env EXPO_OFFLINE=0 npm run android`.

**Alternative:** Run `npx expo start` only, then press **`a`** in the terminal to open Android (after Metro is up).

## iOS on Windows / Linux: Xcode / `open` / App Store errors

**Cause:** The iOS Simulator and **Xcode run only on macOS**. On Windows, `expo start --ios` tries mac-only steps (`open` App Store) and fails.

**Fix:** On non-macOS, `npm run ios` / `npm run ios:clear` start **Metro only** and print a short hint. Use **`npm run web`**, or **`npm start`** + **Expo Go** on a physical iPhone, or **EAS Build** / a Mac for Simulator builds.

## Expo CLI: `bodyStream` during `expo start`

**Cause:** Expo’s dependency doctor fetches native module versions from Expo’s servers; a bad response or blocked network can surface as `bodyStream` on the cached fetch path.

**Fix:** `run-expo-android.cjs` sets **`EXPO_OFFLINE=1`** by default. If you still see this on plain `expo start`, run with offline mode or fix firewall/VPN/proxy access to `expo.dev`.

## ESLint: `plugin:react-native/recommended` not found

**Cause:** `eslint-plugin-react-native` v4 does not ship a `recommended` shared config (only `all`). Extending `plugin:react-native/recommended` makes ESLint fail.

**Fix:** Do not extend `plugin:react-native/recommended`. Keep `plugins: ['react-native']` and enable rules under `rules` (see `.eslintrc.js`).

## ESLint: missing package

If you see `Cannot find module 'eslint-plugin-react-native'`:

```bash
cd mobile
npm install
```

## ESLint: `typescript with invalid interface loaded as resolver`

**Cause:** `.eslintrc.js` used `settings['import/resolver'].typescript` (via `plugin:import/typescript`) but `eslint-import-resolver-typescript` was not installed, so the resolver module failed to load.

**Fix:** Install resolvers (pinned in `package.json`):

- `eslint-import-resolver-typescript@^3.6.3` (works with ESLint 8 + `@typescript-eslint` v6; avoid v4 resolver if npm reports peer conflicts)
- `eslint-import-resolver-node@^0.3.9`

Then run `npm install` in `mobile/`. Ensure `import/order` lives under **`rules`**, not under `settings`.

If `npm install` still fails on peers, use:

```bash
npm install --legacy-peer-deps
```

## TypeScript

```bash
npm run typecheck
```

## Lint

```bash
npm run lint
npm run lint:fix
```

### ESLint: “that TSConfig does not include this file” (`.eslintrc.js`, `index.js`, `scripts/*.js`)

**Cause:** `parserOptions.project` was set for the whole repo, but plain JS files are not listed in `tsconfig.json`.

**Fix:** `project` is only applied to `**/*.ts` / `**/*.tsx` in `.eslintrc.js` overrides (already configured). Re-run `npm run lint`.

### Zero ESLint warnings (current profile)

Many rules are set to **`off`** in `.eslintrc.js` so `npm run lint` stays clean while the app is still typed gradually (`no-explicit-any`, heavy `import/order`, `react-hooks/exhaustive-deps`, etc.). Re-enable those rules file-by-file or when you add stricter CI.

`index.js` and `scripts/**/*.js` allow `console` (entry + build scripts).

## Deep linking

`src/navigation/LinkingConfig.ts` maps URL paths to Expo Router groups. Canonical dynamic routes use `(rooms)/[id]` and `(booking)/[id]` only (no duplicate `(rooms)` / `(booking)` group aliases).

## Backend / API

- Ensure `.env` / `EXPO_PUBLIC_API_URL` points at your running Django host.
- Verify CORS and auth if login or admin calls fail.
