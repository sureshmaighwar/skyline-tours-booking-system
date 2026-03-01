# Contributing to Skyline Tours Mobile

Thanks for your interest in contributing. This document covers how to set up the project, code style, and the PR process.

## Development setup

1. **Prerequisites:** Node.js 18+, npm or yarn, Expo CLI (optional; `npx expo` is enough), EAS CLI for builds (`npm i -g eas-cli`).
2. **Install:** From the `mobile` directory run `npm install`.
3. **Start:** `npm start` then choose iOS/Android/Web, or `npm run android` / `npm run ios` / `npm run web`.
4. **Backend:** Ensure the backend and API are running (e.g. via root `docker compose up`). The app uses the API URL from env (e.g. `EXPO_PUBLIC_API_URL`).

## Code style

- **Formatting:** Prettier (single quotes, trailing commas, 2-space indent, print width 100). Run `npx prettier --write .` before committing.
- **Linting:** ESLint with Expo and React Native rules. Run `npm run lint` and fix reported issues.
- **TypeScript:** Strict mode. Run `npm run typecheck` and fix type errors.
- **Imports:** Use path aliases `@/` for `src/` and `@shared/` for shared code. Keep import order consistent (ESLint import-order rule).

## Testing

- **Unit / integration:** Jest with `jest-expo`. Run `npm test`.
- Add or update tests for new features or bug fixes when practical.
- Keep `jest.setup.ts` mocks in sync with major Expo/React Native usage (e.g. expo-router, expo-secure-store).

## Pull request process

1. Branch from the default branch (e.g. `main` or `develop`).
2. Make changes; ensure `npm run lint`, `npm run typecheck`, and `npm test` pass.
3. Update `CHANGELOG.md` under `[Unreleased]` for user-facing or notable changes.
4. Open a PR with a clear description and reference any issues.
5. Address review feedback; maintainers will merge when ready.

## Builds

- **Local dev:** Use `npm start` and device/simulator or web.
- **EAS builds:** Use `npm run build`, `npm run build:dev`, `npm run build:preview`, or `npm run build:prod`. Scripts `scripts/build-android.sh` and `scripts/build-ios.sh` wrap EAS build with an optional profile argument.
- **Submit:** `npm run submit` (EAS submit) after a successful build.

## Questions

Open an issue for bugs, feature requests, or questions about contributing.
