/**
 * App navigator: protects only authenticated routes; home, rooms, and auth are public.
 * Waits briefly for store rehydration so we don't redirect before persisted token is loaded.
 *
 * Public routes (no login required): (tabs) home, (tabs) rooms, (tabs) contact, (tabs) about,
 * (tabs) profile/bookings (show "sign in" prompts), (auth), (rooms), (booking) for browsing.
 *
 * Protected routes (redirect to login if not authenticated): (account), (admin).
 */
import React, { useEffect, useState } from "react";
import { useRouter, useSegments } from "expo-router";
import { useAuthStore } from "@/store/authStore";
import type { AuthState } from "@/shared";
import { linkingPrefixes } from "./LinkingConfig";

const REHYDRATE_DELAY_MS = 150;

/** Route groups that require authentication. Only these redirect to login when not authenticated. */
const PROTECTED_GROUPS = ["(account)", "(admin)"];

function isProtectedSegment(segment: string | undefined): boolean {
  return segment != null && PROTECTED_GROUPS.includes(segment);
}

export function AppNavigator({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const segments = useSegments();
  const isAuthenticated = useAuthStore((s: AuthState) => s.isAuthenticated);
  const [isReady, setIsReady] = useState(false);
  const [isAuthChecked, setIsAuthChecked] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setIsAuthChecked(true);
      setIsReady(true);
    }, REHYDRATE_DELAY_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!isReady || !isAuthChecked) return;

    const rootSegment = segments[0];
    const inAuthGroup = rootSegment === "(auth)";
    const inTabsGroup = rootSegment === "(tabs)";
    const inProtectedGroup = isProtectedSegment(rootSegment);

    if (!isAuthenticated && inProtectedGroup) {
      router.replace("/(auth)/login");
      return;
    }
    if (isAuthenticated && inAuthGroup) {
      router.replace("/(tabs)");
      return;
    }
    if (
      isAuthenticated &&
      !inTabsGroup &&
      !inAuthGroup &&
      rootSegment !== "(rooms)" &&
      rootSegment !== "(booking)" &&
      !isProtectedSegment(rootSegment)
    ) {
      router.replace("/(tabs)");
    }
  }, [isAuthenticated, segments, isReady, isAuthChecked, router]);

  return <>{children}</>;
}

/** Linking prefixes for Expo / React Navigation */
export { linkingPrefixes };

export default AppNavigator;
