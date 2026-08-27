/**
 * Admin door locks: stack (list → detail) without duplicate headers (parent Tabs supplies header).
 */
import { Stack } from "expo-router";

export default function AdminDoorLocksStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "slide_from_right",
        contentStyle: { flex: 1, backgroundColor: "#f9fafb" },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="[id]" />
    </Stack>
  );
}
