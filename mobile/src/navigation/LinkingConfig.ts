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
      Auth: {
        path: "auth",
        screens: {
          Login: "login",
          Register: "register",
          ForgotPassword: "forgot-password",
        },
      },
      Main: {
        path: "",
        screens: {
          Home: "",
          Rooms: "rooms",
          Bookings: "bookings",
          Profile: "profile",
        },
      },
      Booking: "booking/:id",
      Payment: "payment/:status",
      Verify: "verify/:token",
    },
  },
};
