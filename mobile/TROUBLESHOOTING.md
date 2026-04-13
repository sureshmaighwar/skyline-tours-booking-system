# Mobile app troubleshooting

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
