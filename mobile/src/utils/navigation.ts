/**
 * Navigation helpers and deep link route names (i18n-friendly route labels).
 */
export const ROUTES = {
  HOME: "/(tabs)",
  ROOMS: "/(tabs)/rooms",
  ROOM_DETAIL: (id: string | number) => `/(rooms)/${id}`,
  BOOKINGS: "/(tabs)/bookings",
  BOOKING_DETAIL: (id: string | number) => `/(booking)/${id}`,
  PROFILE: "/(tabs)/profile",
  ABOUT: "/(tabs)/about",
  CONTACT: "/(tabs)/contact",
  LOGIN: "/(auth)/login",
  REGISTER: "/(auth)/register",
  FORGOT_PASSWORD: "/(auth)/forgot-password",
  ADMIN_DASHBOARD: "/(admin)",
  ADMIN_ROOMS: "/(admin)/rooms",
  ADMIN_BOOKINGS: "/(admin)/bookings",
  ADMIN_CUSTOMERS: "/(admin)/customers",
  ADMIN_ROLES: "/(admin)/roles",
  ADMIN_REPORTS: "/(admin)/reports",
  ADMIN_SETTINGS: "/(admin)/settings",
} as const;

/** Route name keys for nav labels (t('nav.home') etc.). */
export const ROUTE_LABEL_KEYS: Record<string, string> = {
  "/(tabs)": "nav.home",
  "/(tabs)/rooms": "nav.rooms",
  "/(tabs)/bookings": "nav.bookings",
  "/(tabs)/profile": "nav.profile",
  "/(tabs)/about": "about.title",
  "/(tabs)/contact": "nav.contact",
};
