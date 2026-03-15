# admin_fix_04: Fix All Non-Working Buttons – Summary

## 1. Button component (`mobile/src/components/ui/Button.tsx`)

- **Min touch target:** `minHeight` uses `Math.max(sizeMap[size], 44)` so all sizes meet 44px minimum; `minWidth` at least 44px.
- **hitSlop:** Set to `{ top: 12, bottom: 12, left: 12, right: 12 }` for a larger tap area.
- **Pressed state:** Existing scale animation (0.97 on press) kept; no extra style changes.
- **onPress:** Wired through `handlePress`; only fires when not disabled/loading; `onPress` prop is passed through.
- **Dev logging:** In development, `console.log("[Button] press:", title)` on press (guarded by `isDev` from `globalThis.__DEV__` or `process.env.NODE_ENV === "development"`).

---

## 2. Buttons fixed (previously no-op or placeholder)

### Admin

| Location | Button | Fix |
|----------|--------|-----|
| `app/(admin)/bookings.tsx` | Booking list row (Pressable) | Opens detail modal with booking info (reference, room, dates, total, status, guest). |
| `app/(admin)/bookings.tsx` | Modal "Close" | Closes detail modal. |
| `app/(admin)/dashboard.tsx` | Check in guest | Navigates to `/(admin)/bookings`. |
| `app/(admin)/dashboard.tsx` | Check out guest | Navigates to `/(admin)/bookings`. |
| `src/components/layout/AdminHeader.tsx` | Notification bell | Shows alert "Notifications" / "No new notifications." |

### Account / User

| Location | Button | Fix |
|----------|--------|-----|
| `app/(account)/settings.tsx` | Save (notification prefs) | Loads/saves notification prefs to AsyncStorage (`settings_notification_prefs`), shows success/error alert, loading state. |
| `app/(account)/booking/[id].tsx` | Download invoice | Calls `getBookingInvoice(id)`, shows alert with reference, dates, room, guests, total. |
| `app/(booking)/confirmation.tsx` | Download receipt | Navigates to `/(tabs)/bookings` and shows alert to open a booking to download receipt. |

---

## 3. New / updated code

- **`mobile/src/services/bookings.service.ts`:** `getBookingInvoice(id)` and `BookingInvoiceData` type; calls `GET /bookings/:id/invoice/`.
- **`mobile/app/(account)/settings.tsx`:** Load/save notification preferences from/to AsyncStorage, `handleSaveNotifications`, loading state.
- **`mobile/app/(admin)/bookings.tsx`:** `detailBooking` state, detail modal (Modal from `@/components/ui`), row `onPress` sets `detailBooking`.
- **i18n (en):** `notifications.title`, `notifications.empty`, `profile.settings_saved`, `booking.open_booking_for_receipt`.

---

## 4. Buttons already working (unchanged)

- Auth: login, register, forgot password, back to login (existing handlers).
- Admin: New booking, Room maintenance, Generate report, Bookings link, pagination (Previous/Next), Add room, Save/Cancel in room modal, Add customer/employee, Save/Cancel in user modals, Save in admin settings.
- Account: Change password (navigates to forgot-password), Logout (confirm + clear tokens), Cancel booking (modal + mutation), Contact support (navigate to profile).
- Booking detail: Cancel (modal + API), Contact support.
- Confirmation: View Booking, Rooms, Retry, Contact support.
- Checkout: Back, Next.
- Other: Tab bar, back, menu, form submit buttons with validation/loading as already implemented.

---

## 5. Testing suggestions

- **Web:** Click each fixed button and confirm navigation, modal, or alert.
- **Touch:** Ensure 44x44 + hitSlop; no accidental double-fires.
- **Loading:** Save (settings) and Download invoice show loading then reset.
- **Dev:** In dev, confirm console log on button press for easier debugging.
