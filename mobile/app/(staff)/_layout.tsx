/**
 * Staff portal: housekeeping, maintenance, general staff — not the operational admin tabs.
 */
import { useEffect } from "react";

import { ActivityIndicator, View } from "react-native";

import { Stack, useRouter } from "expo-router";

import { RoleMenu } from "@/components/layout/RoleMenu";
import {
  getRedirectPath,
  isAdminOperationalUser,
  isStaffPortalUser,
  resolveRoleFromUser,
} from "@/config/dashboard.config";
import { useAuthStoreHydrated } from "@/hooks/useAuthStoreHydrated";
import { useAuthStore } from "@/store/authStore";

export default function StaffLayout() {
  const router = useRouter();
  const authHydrated = useAuthStoreHydrated();
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    if (!authHydrated) return;
    if (!user) {
      router.replace("/(auth)/login");
      return;
    }
    const role = resolveRoleFromUser(user);
    if (isAdminOperationalUser(user)) {
      router.replace(getRedirectPath(role));
      return;
    }
    if (!isStaffPortalUser(user)) {
      router.replace("/(tabs)");
    }
  }, [user, router, authHydrated]);

  if (!authHydrated) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#ffffff" }}>
        <ActivityIndicator size="large" color="#1e40af" />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#f8fafc" }}>
      <RoleMenu variant="horizontal" />
      <View style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            headerShown: true,
            headerTitleAlign: "center",
            headerStyle: { backgroundColor: "#ffffff" },
            headerTintColor: "#1e40af",
            headerShadowVisible: false,
          }}
        />
      </View>
    </View>
  );
}
