/**
 * Booking stack: custom chrome via GuestAppShell (no native header).
 */
import { Stack } from "expo-router";

export default function BookingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    />
  );
}
