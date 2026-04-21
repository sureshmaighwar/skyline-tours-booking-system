/**
 * App navigator: protects authenticated routes; home, rooms, and auth are public.
 * Waits briefly for store rehydration so we don't redirect before persisted token is loaded.
 *
 * Protected route groups (unauthenticated → login): (account), (admin), (staff).
 */
import React, { useEffect, useState } from "react";

import { useRouter, useSegments } from "expo-router";

import { getAuthenticatedHomeRoute } from "@/config/dashboard.config";
import type { AuthState } from "@/shared";
import { useAuthStore } from "@/store/authStore";

import { linkingPrefixes } from "./LinkingConfig";

const PROTECTED_GROUPS = ["(account)", "(admin)", "(staff)"];

function isProtectedSegment(segment: string | undefined): boolean {
  return segment != null && PROTECTED_GROUPS.includes(segment);
}

export function AppNavigator({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const segments = useSegments();
  const isAuthenticated = useAuthStore((s: AuthState) => s.isAuthenticated);
  const [isReady, setIsReady] = useState(false);
  const [isAuthChecked, setIsAuthChecked] = useState(false);

  /** Wait for zustand persist rehydration so isAuthenticated/token are restored from storage. */
  useEffect(() => {
    let cancelled = false;
    const finish = () => {
      if (!cancelled) {
        setIsAuthChecked(true);
        setIsReady(true);
      }
    };
    const p = useAuthStore.persist;
    if (!p || typeof p.hasHydrated !== "function") {
      finish();
      return () => {
        cancelled = true;
      };
    }
    if (p.hasHydrated()) {
      finish();
      return () => {
        cancelled = true;
      };
    }
    const unsub = p.onFinishHydration(finish);
    return () => {
      cancelled = true;
      if (typeof unsub === "function") unsub();
    };
  }, []);

  useEffect(() => {
    if (!isReady || !isAuthChecked) return;

    const rootSegment = segments[0];
    const inAuthGroup = rootSegment === "(auth)";
    const inTabsGroup = rootSegment === "(tabs)";
    const inProtectedGroup = isProtectedSegment(rootSegment);
    const user = useAuthStore.getState().user;

    if (!isAuthenticated && inProtectedGroup) {
      router.replace("/(auth)/login");
      return;
    }
    const authScreen = segments[1];
    const onVerifyEmailRoute = inAuthGroup && authScreen === "verify-email";
    if (isAuthenticated && inAuthGroup && !onVerifyEmailRoute) {
      router.replace((getAuthenticatedHomeRoute(user) as `${string}`) as any);
      return;
    }
    if (
      isAuthenticated &&
      !inTabsGroup &&
      !inAuthGroup &&
      rootSegment !== "(rooms)" &&
      rootSegment !== "(booking)" &&
      rootSegment !== "(admin)" &&
      rootSegment !== "(staff)" &&
      rootSegment !== "dashboard" &&
      !isProtectedSegment(rootSegment)
    ) {
      router.replace((getAuthenticatedHomeRoute(user) as `${string}`) as any);
    }
  }, [isAuthenticated, segments, isReady, isAuthChecked, router]);

  return <>{children}</>;
}

/** Linking prefixes for Expo / React Navigation */
export { linkingPrefixes };

export default AppNavigator;
