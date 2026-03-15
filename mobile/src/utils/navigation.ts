/**
 * Navigation helpers and deep link route names (i18n-friendly route labels).
 */
import type { Href } from "expo-router";

export const ROUTES = {
  HOME: "/(tabs)" as Href,
  ROOMS: "/(tabs)/rooms" as Href,
  ROOM_DETAIL: (id: string | number) => `/(rooms)/${id}` as Href,
  BOOKINGS: "/(tabs)/bookings" as Href,
  BOOKING_DETAIL: (id: string | number) => `/(booking)/${id}` as Href,
  PROFILE: "/(tabs)/profile" as Href,
  ABOUT: "/(tabs)/about" as Href,
  CONTACT: "/(tabs)/contact" as Href,
  LOGIN: "/(auth)/login" as Href,
  REGISTER: "/(auth)/register" as Href,
  FORGOT_PASSWORD: "/(auth)/forgot-password" as Href,
  ADMIN_DASHBOARD: "/(admin)" as Href,
  ADMIN_ROOMS: "/(admin)/rooms" as Href,
  ADMIN_BOOKINGS: "/(admin)/bookings" as Href,
  ADMIN_CUSTOMERS: "/(admin)/customers" as Href,
  ADMIN_ROLES: "/(admin)/roles" as Href,
  ADMIN_REPORTS: "/(admin)/reports" as Href,
  ADMIN_SETTINGS: "/(admin)/settings" as Href,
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
