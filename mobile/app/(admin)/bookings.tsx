/**
 * Legacy admin tab: redirects to reservations.
 */
import { Redirect } from "expo-router";

export default function AdminBookingsRedirect() {
  return <Redirect href="/(admin)/reservations" />;
}
