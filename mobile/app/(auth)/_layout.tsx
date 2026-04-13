/**
 * Auth stack layout: full screen, no bottom nav.
 * Role-based redirect after login is handled in AppNavigator; this effect covers deep links into auth while already signed in.
 */
import { useEffect } from "react";

import { useRouter } from "expo-router";

import { getAuthenticatedHomeRoute } from "@/config/dashboard.config";
import type { AuthState } from "@/shared";
import { useAuthStore } from "@/store/authStore";

import { AuthNavigator } from "@/navigation/AuthNavigator";

export default function AuthLayout() {
  const router = useRouter();
  const isAuthenticated = useAuthStore((s: AuthState) => s.isAuthenticated);
  const user = useAuthStore((s: AuthState) => s.user);
  const redirectPath = useAuthStore((s: AuthState) => s.redirectPath);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    const path = redirectPath ?? getAuthenticatedHomeRoute(user);
    router.replace(path as any);
  }, [isAuthenticated, user, redirectPath, router]);

  return <AuthNavigator />;
}
