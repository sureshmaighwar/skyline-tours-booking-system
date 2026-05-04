import React from "react";

import { Stack } from "expo-router";

export default function PoliciesStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "slide_from_right",
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="privacy" />
      <Stack.Screen name="terms" />
      <Stack.Screen name="cancellation" />
      <Stack.Screen name="payment" />
      <Stack.Screen name="cookies" />
      <Stack.Screen name="acceptable-use" />
    </Stack>
  );
}
