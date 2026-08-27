/**
 * Rooms stack: custom chrome via GuestAppShell on screens (no native header).
 */
import { Stack } from "expo-router";

export default function RoomsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    />
  );
}
