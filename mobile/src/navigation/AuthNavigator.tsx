/**
 * Auth stack navigator: Login, Register, ForgotPassword.
 * No header; used in app/(auth)/_layout.tsx.
 */
import React from "react";

import { Stack } from "expo-router";

const screenOptions = {
  headerShown: false,
  animation: "slide_from_right" as const,
  gestureEnabled: true,
};

export function AuthNavigator() {
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="login" options={{ title: "Sign In" }} />
      <Stack.Screen name="register" options={{ title: "Create Account" }} />
      <Stack.Screen name="forgot-password" options={{ title: "Reset Password" }} />
      <Stack.Screen name="force-password-reset" options={{ title: "Set Password" }} />
      <Stack.Screen name="verify-email" options={{ title: "Verify Email" }} />
    </Stack>
  );
}

export default AuthNavigator;
