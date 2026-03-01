/**
 * App navigator: switches between Auth and Main based on auth state.
 * Handles redirects and deep linking (skyline://).
 */
import React, { useEffect, useState } from "react";
import { useRouter, useSegments } from "expo-router";
import { useAuthStore } from "@/store/authStore";
import type { AuthState } from "@shared/store";
import { linkingPrefixes } from "./LinkingConfig";

export function AppNavigator({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const segments = useSegments();
  const isAuthenticated = useAuthStore((s: AuthState) => s.isAuthenticated);
  const [isReady, setIsReady] = useState(false);
  const [isAuthChecked, setIsAuthChecked] = useState(false);

  useEffect(() => {
    setIsAuthChecked(true);
    setIsReady(true);
  }, []);

  useEffect(() => {
    if (!isReady || !isAuthChecked) return;

    const inAuthGroup = segments[0] === "(auth)";
    const inTabsGroup = segments[0] === "(tabs)";

    if (!isAuthenticated && !inAuthGroup) {
      router.replace("/(auth)/login");
      return;
    }
    if (isAuthenticated && inAuthGroup) {
      router.replace("/(tabs)");
      return;
    }
    if (isAuthenticated && !inTabsGroup && !inAuthGroup && segments[0] !== "(rooms)" && segments[0] !== "(booking)" && segments[0] !== "(account)") {
      router.replace("/(tabs)");
    }
  }, [isAuthenticated, segments, isReady, isAuthChecked]);

  return <>{children}</>;
}

/** Linking prefixes for Expo / React Navigation */
export { linkingPrefixes };

export default AppNavigator;
