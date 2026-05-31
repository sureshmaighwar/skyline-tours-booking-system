# Stayline Design System

Unified UI/UX system for the Skyline Tours / Stayline mobile app. Use these tokens and guidelines across all pages and components.

---

## 1. Color Palette

### Brand (Stayline)
| Token | Hex | Usage |
|-------|-----|--------|
| **Primary** | `#1e40af` | Primary buttons, links, key CTAs |
| **Primary Dark** | `#1e3a8a` | Hover/pressed primary |
| **Secondary** | `#3b82f6` | Secondary buttons, info accents |
| **Accent** | `#ec4899` | Highlights, badges, special actions |

### Semantic
| Token | Hex | Usage |
|-------|-----|--------|
| **Success** | `#10b981` | Success toasts, confirmations, valid states |
| **Warning** | `#f59e0b` | Warnings, caution states |
| **Error** | `#ef4444` | Errors, destructive actions, validation |
| **Info** | `#0288d1` / `#03a9f4` | Informational toasts, hints |

### Neutrals
| Token | Hex |
|-------|-----|
| **White** | `#ffffff` |
| **Black** | `#000000` |
| **Gray 50–900** | `#fafafa` → `#212121` (see `theme.colors`) |

Use `theme.colors` from `@/components/ui/theme` everywhere. Do not hardcode hex values in components.

---

## 2. Typography

### Scale (font size / line height)
- **xs**: 12px / 16px (1.33)
- **sm**: 14px / 20px (1.43)
- **base**: 16px / 24px (1.5) — body default
- **lg**: 18px / 22px (1.22) — subheadings
- **xl**: 20px / 28px (1.4)
- **2xl**: 24px / 29px (1.2) — section titles
- **3xl**: 32px / 38px (1.2) — page titles
- **4xl**: 40px / 44px (1.1) — hero

**Guidelines:**
- **Headings:** Bold (700). Prefer Poppins when loaded; fallback system font.
- **Body:** Regular (400). Prefer Inter when loaded; fallback system font.
- **Line height:** ~1.4 body, ~1.2 headings.
- Use `theme.typography` and spread into `Text` styles.

---

## 3. Spacing (4px Grid)

| Token | Value | Usage |
|-------|--------|--------|
| 0 | 0 | Reset |
| 1 | 4px | Tight gaps |
| 2 | 8px | Inline gaps |
| 3 | 12px | Small padding |
| 4 | 16px | Default padding, card padding |
| 5 | 20px | — |
| 6 | 24px | Section padding, card padding (large) |
| 8 | 32px | Between sections |
| 10 | 40px | — |
| 12 | 48px | Large sections |
| 16 | 64px | Page margins (large) |

Use only these values. Import `theme.spacing` from `@/components/ui/theme`. Prefer 16px or 24px for card padding.

---

## 4. Border Radius

| Token | Value | Usage |
|-------|--------|--------|
| none | 0 | — |
| sm | 4px | Badges, tags |
| md | 8px | Inputs, toasts |
| lg | 12px | Cards, buttons |
| xl | 16px | Modals (top corners), large cards |
| 2xl | 24px | — |
| full | 9999 | Pills, avatars |

**Cards:** Use `radius.lg` (12px). **Inputs:** Use `radius.md` (8px). **Buttons:** Use `radius.lg` (12px).

---

## 5. Shadows

| Token | Usage | Web (boxShadow) | Native (elevation + shadow*) |
|-------|--------|------------------|-----------------------------|
| **sm** | Cards (default) | `0 1px 3px rgba(0,0,0,0.06)` | elevation 2 |
| **md** | Cards (hover), dropdowns | `0 2px 8px rgba(0,0,0,0.08)` | elevation 4 |
| **lg** | Modals, popovers | `0 4px 16px rgba(0,0,0,0.12)` | elevation 8 |

Use `theme.shadows` and Platform-specific application (see `adminStyles.card`).

---

## 6. Animation Timings

We use **React Native Reanimated** (not Framer Motion). Prefer `withTiming` / `withSpring` with these timings:

| Use case | Duration | Easing |
|----------|----------|--------|
| **Fade in** | 300ms | ease-out |
| **Slide up** | 300ms | ease-out |
| **Scale in** | 200ms | ease-out |
| **Hover / press** | 150ms | ease |
| **Modal open/close** | 200–300ms | ease-out |

**Button press:** Scale to 0.97 with spring (damping 15, stiffness 400).  
**Hover (web):** Optional scale 1.02–1.05 with 150ms ease.

---

## 7. Component Guidelines

### Buttons
- **Primary:** Background `#1e40af`, white text.
- **Secondary:** Background `#3b82f6`, white text.
- **Outline:** Transparent background, 2px border `#1e40af`.
- **Danger:** Background `#ef4444`, white text.
- **Sizes:** sm (min-height 44px), md (44px), lg (48px). Min touch target 44×44.
- **Border radius:** 12px. **Hover/press:** Scale 0.97 (spring).

### Inputs
- **Height:** Min 44px.
- **Border:** 1px solid `#d1d5db` (default).
- **Focus:** Border `#1e40af`.
- **Error:** Border `#ef4444`.
- **Border radius:** 8px. **Padding:** 12px horizontal/vertical.

### Cards
- **Background:** White.
- **Border:** 1px solid `#e5e7eb`.
- **Border radius:** 12px.
- **Padding:** 16px or 24px.
- **Shadow:** sm (default); md on hover if interactive.

### Modals / Dialogs
- **Backdrop:** `rgba(0,0,0,0.5)` (50% opacity).
- **Panel:** White, border radius 12px (top corners 16px if bottom sheet).
- **Header:** Border bottom, padding 16px, title 18px bold, close (X) top-right.
- **Footer:** Primary + outline buttons, consistent spacing.

### Toasts
- **Success:** Green background (`#10b981`).
- **Error:** Red (`#ef4444`).
- **Warning:** Amber (`#f59e0b`).
- **Info:** Blue (`#0288d1` or `#3b82f6`).
- **Position:** Top or bottom (configurable); prefer top-right on web.
- **Auto-dismiss:** 5 seconds (5000ms).

### Empty States
- **Title:** 18px, bold.
- **Description:** 14px, gray (`gray500`/`gray600`).
- **Illustration:** Consistent style (icon or SVG).
- **CTA:** Primary or outline button when applicable.

### Error States
- **Icon:** Red, 24–32px.
- **Message:** 14px, red (`colors.error`).
- **Retry button:** Primary or outline when applicable.

### Loading States
- **Button:** Spinner (small) inside button, same color as text.
- **Screens:** Skeleton placeholders or centered spinner; consistent spinner size (large for full screen) and color (primary).

---

## 8. File References

- **Theme tokens:** `src/components/ui/theme.ts`
- **Admin styles:** `src/styles/adminStyles.ts`
- **Components:** `src/components/ui/` (Button, Input, Modal, Toast, etc.)

Always import colors, spacing, typography, radius, and shadows from `@/components/ui/theme` to keep the app consistent with this design system.

---

## 9. Guest (customer) UI — light premium

Customer-facing flows (Our Rooms, room detail, checkout) use an extended token set in `theme.ts`:

| Token | Usage |
|-------|--------|
| `surfaces.page` | Page background (`#f8fafc`) |
| `surfaces.card` | Cards and toolbars |
| `gradients.hero` | `GuestHero` gradient header |
| `shadows.card` / `shadows.hero` | Elevation on cards and heroes |
| `guestLayout.maxContentWidth` | ~1280px centered content on web |

**Primitives** (`src/components/guest/`):

- `GuestHero` — gradient header, breadcrumbs, title
- `GuestSurface` — rounded section shell (replaces ad-hoc white cards)
- `GuestToolbar` — search, sort, view toggle, filters (sticky on web)
- `SpecChip` — icon + label + value (guests, size, floor, view)
- `PriceBlock` — prominent nightly rate + meta
- `AmenityPill` / `AmenityPillRow` — named amenity chips on room cards

**Pages:** `(tabs)/rooms.tsx`, `(rooms)/[id].tsx`, `(booking)/checkout.tsx`, `(booking)/confirmation.tsx`.

**Pricing:** `useCheckoutPricing` in `src/hooks/useCheckoutPricing.ts` — single source for nights, taxes, and totals on detail and checkout.

Do not hardcode `#1e40af` in guest screens; use `colors.primary` and guest surfaces.

---

## 10. Guest UI V2 (navigation + immersive)

**Shell:** [`GuestAppShell`](../components/layout/GuestAppShell.tsx) — `Header` + optional [`GuestBreadcrumbBar`](../components/guest/GuestBreadcrumbBar.tsx).

| `scrollMode` | Use on | Scroll owner | Footer |
|--------------|--------|--------------|--------|
| `shell` (default) | Rooms list, room detail, confirmation | Shell `ScrollView` (footer after content) | `footerVariant="full"` inside scroll |
| `child` | Checkout | Screen inner `ScrollView` | `hideFooter` on checkout |

Web: child mode uses `flex: 1` + `minHeight: 0` on the scroll host so nested scroll is not trapped. Vertical scroll indicator enabled on web for shell routes.

**Footer:** [`Footer`](../components/layout/Footer.tsx) — `variant="full" | "compact"`. Room detail uses **`scrollMode="shell"`** with full footer at page end (same as home). Pass `scrollRef` / `onScroll` to `GuestAppShell` for anchor navigation.

**Rooms grid:** [`rooms.tsx`](../app/(tabs)/rooms.tsx) — columns from content width: 4 @ ≥1200px, 3 @ ≥900px, 2 @ ≥560px; compact [`RoomCard`](../components/ui/RoomCard.tsx) (grid image ~168px, list row ~140px).

**Tokens:** `glass` (frosted surfaces), `displayType` (editorial headings).

**Room detail:** [`RoomDetailLayout`](../components/room-detail/RoomDetailLayout.tsx) — no inner `ScrollView`; desktop main + sticky booking sidebar in document flow; shell owns scroll. Mobile booking via expandable block in page content.

**Checkout:** [`CheckoutOrderSummary`](../components/checkout/CheckoutOrderSummary.tsx) sticky sidebar on desktop; `hideFooter` on checkout; bottom CTA in document flow (sticky on web).
