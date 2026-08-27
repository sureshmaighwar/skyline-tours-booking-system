/**
 * Auth stack layout: full screen, no bottom nav.
 * Role-based redirect after login is handled in AppNavigator; this effect covers deep links into auth while already signed in.
 */
import { useEffect } from "react";

import { useRootNavigationState, useRouter, useSegments } from "expo-router";

import { getAuthenticatedHomeRoute } from "@/config/dashboard.config";
import type { AuthState } from "@/shared";
import { useAuthStore } from "@/store/authStore";

import { AuthNavigator } from "@/navigation/AuthNavigator";

export default function AuthLayout() {
  const router = useRouter();
  const segments = useSegments();
  const rootNavigationState = useRootNavigationState();
  const isAuthenticated = useAuthStore((s: AuthState) => s.isAuthenticated);
  const user = useAuthStore((s: AuthState) => s.user);
  const redirectPath = useAuthStore((s: AuthState) => s.redirectPath);

  useEffect(() => {
    // Web deep links (e.g. /verify-email?token=...) can mount this layout before the root
    // NavigationContainer is ready; router.replace() would throw assertIsReady otherwise.
    if (!rootNavigationState?.key) return;
    const onVerifyEmail = segments[0] === "(auth)" && segments[1] === "verify-email";
    if (onVerifyEmail) return;
    if (!isAuthenticated || !user) return;
    const path = redirectPath ?? getAuthenticatedHomeRoute(user);
    router.replace(path as any);
  }, [rootNavigationState?.key, segments, isAuthenticated, user, redirectPath, router]);

  return <AuthNavigator />;
}
