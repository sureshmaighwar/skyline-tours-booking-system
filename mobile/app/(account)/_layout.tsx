/**
 * Account stack layout.
 */
import { Stack } from "expo-router";

export default function AccountLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        title: "Account",
      }}
    />
  );
}
