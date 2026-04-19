/**
 * Navigation types for Expo Router / React Navigation. Deep link paths match LinkingConfig.
 */
export type RootStackParamList = {
  "(tabs)": undefined;
  dashboard: undefined;
  "(auth)": undefined;
  "(auth)/login": undefined;
  "(auth)/register": undefined;
  "(auth)/forgot-password": undefined;
  "(rooms)": { id: string };
  "(rooms)/[id]": { id: string };
  "(booking)": { id: string };
  "(booking)/[id]": { id: string };
  "(admin)": undefined;
  "(admin)/dashboard": undefined;
  "(admin)/rooms": undefined;
  "(admin)/bookings": undefined;
  "(admin)/customers": undefined;
  "(admin)/roles": undefined;
  "(admin)/reports": undefined;
  "(admin)/settings": undefined;
};

export type AuthStackParamList = {
  login: undefined;
  register: undefined;
  "forgot-password": undefined;
};

export type MainTabParamList = {
  index: undefined;
  rooms: undefined;
  bookings: undefined;
  profile: undefined;
  about: undefined;
  contact: undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
    interface AuthParamList extends AuthStackParamList {}
  }
}
