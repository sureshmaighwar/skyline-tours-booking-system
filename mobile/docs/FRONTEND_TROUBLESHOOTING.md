# Frontend troubleshooting (Expo Router web + React Native)

## React minified error #185 / “Maximum update depth exceeded” / “Too many re-renders”

These messages often point to the same class of bug: **something schedules updates faster than React can finish a commit** (navigation `replace`, `setState`, store updates, or effects without guards).

### Checklist (work top-down)

1. **Expo Router / navigation**
   - Multiple `router.replace` / `router.push` in the same transition (e.g. route screen + root layout + `AppNavigator`) → dedupe with refs and a single canonical redirect layer (`AppNavigator`).
   - URL path vs `useSegments()`: a bare web path like `/reservations` can briefly expose `segments[0] === "reservations"` instead of `"(admin)"`, so a “catch-all → send user home” guard misfires and fights the real route → **#185**. Fix: explicit alias handling + exclude transient segment names before catch-all.
   - Trailing slash vs `/(tabs)` vs `/(tabs)/`: normalize targets so two “equal” routes do not alternate.

2. **Effects**
   - Any `useEffect` that calls `setState` or navigation **must** list real dependencies and use guards (e.g. “only if value changed”) so it does not run every commit.
   - Never omit the dependency array unless you intentionally want “every render” (almost never for navigation).

3. **React Query**
   - **Unstable `queryKey`**: putting a **new object** in the key every render (`queryKey: ['x', { page, filters }]`) creates a new query identity every time → refetch churn and heavy re-renders. Prefer primitives, `useMemo`, or a **sorted JSON** string of params.
   - `enabled` must not flip every render unless you intend to; derive it from stable booleans/ids.
   - Do not call `refetch()` or `invalidateQueries()` unconditionally in the render path—only in events, mutations, or guarded effects.

4. **Render body**
   - No `setState`, `router.*`, or `queryClient.*` calls during render.

5. **Zustand / auth**
   - Effects that depend on `user` **object identity** can re-fire on every store tick. Prefer stable deps (`userId`, resolved role string) or read `getState()` inside the effect when you only need a snapshot for a one-shot redirect.

### Expo Router debugging tips

- Log **pathname** (and on web `window.location.pathname`) together with **`useSegments()`** when a loop involves a specific URL.
- Keep **deep link / linking config** aligned with production URLs (e.g. `/reservations` vs `/admin/reservations`).
- Prefer **one** place for auth redirects after login (see `AppNavigator`) to avoid competing replaces.

### React Query: avoiding infinite loops

- Serialize filter objects for keys when needed: sort keys then `JSON.stringify` so logically equal filters share one key.
- Use `queryKey: ['admin', 'reservations', paramsKey]` where `paramsKey` is stable (see `useReservations`).
- Invalidate with broad prefixes (`queryKey: ['admin', 'reservations']`) only from user actions or mutation `onSuccess`, not from render.

### Platform-specific files (`*.web.tsx`)

- Web can resolve `Foo.web.tsx` while TypeScript / another copy might only show `Foo.tsx`. If web imports a helper (e.g. `getDrawerWidth` from `@/styles/responsive`), that export **must** exist in the shared module or web will throw **`… is not a function`** in production.

### Related fixes in this repo

- `/reservations` web alias and catch-all exclusions: `mobile/src/navigation/AppNavigator.tsx`
- Linking: `mobile/src/navigation/LinkingConfig.ts`
- Admin list query key: `mobile/src/hooks/useReservations.ts`

**Hard truth:** infinite update-depth errors are **always** a logic bug in your code (effects, navigation, or unstable keys)—not something to “fix” by disabling boundaries or random `setTimeout` delays.
