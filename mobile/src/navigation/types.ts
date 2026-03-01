/**
 * Navigation param lists for Skyline Tours mobile app.
 * Used for type-safe routing and deep linking.
 */

/** Root stack: Auth flow, Main app, Modals, and deep-link screens */
export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
  /** Modal screens (e.g. booking confirmation, payment) */
  Modals: undefined;
  /** Deep link: booking/:id */
  Booking: { id: string };
  /** Deep link: payment/:status */
  Payment: { status: string };
  /** Deep link: verify/:token */
  Verify: { token: string };
};

/** Auth stack screens */
export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
};

/** Main bottom tab screens */
export type MainTabParamList = {
  Home: undefined;
  Rooms: undefined;
  Bookings: undefined;
  Profile: undefined;
};

/** Room detail (e.g. from Rooms tab) */
export type RoomStackParamList = {
  RoomList: undefined;
  RoomDetail: { id: string };
};

/** Booking flow */
export type BookingStackParamList = {
  Checkout: { roomId: string };
  Confirmation: { bookingId: string };
};

/** Deep link params */
export type DeepLinkParams = {
  'booking/:id': { id: string };
  'payment/:status': { status: string };
  'verify/:token': { token: string };
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
    interface AuthParamList extends AuthStackParamList {}
    interface MainParamList extends MainTabParamList {}
  }
}
