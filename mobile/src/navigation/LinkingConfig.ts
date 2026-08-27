/**
 * Deep linking configuration for Skyline Tours app.
 * Prefixes: skyline:// and https://skylinetours.com
 */
import type { LinkingOptions } from "@react-navigation/native";

const APP_SCHEME = process.env.EXPO_PUBLIC_APP_SCHEME ?? "skyline";
const WEB_URL = "https://skylinetours.com";

export const linkingPrefixes = [
  `${APP_SCHEME}://`,
  `${WEB_URL}/`,
];

export const linkingConfig: LinkingOptions<ReactNavigation.RootParamList> = {
  prefixes: linkingPrefixes,
  config: {
    screens: {
      "(tabs)": "",
      dashboard: "dashboard",
      "(auth)": "auth",
      "(auth)/login": "login",
      "(auth)/register": "register",
      "(auth)/forgot-password": "forgot-password",
      "(rooms)/[id]": "rooms/:id",
      "(booking)/[id]": "booking/:id",
      "(admin)": "admin",
      "(admin)/dashboard": "admin/dashboard",
      "(admin)/rooms": "admin/rooms",
      "(admin)/bookings": "admin/bookings",
      "(admin)/customers": "admin/customers",
      "(admin)/roles": "admin/roles",
      "(admin)/reports": "admin/reports",
      "(admin)/settings": "admin/settings",
    },
  },
};
