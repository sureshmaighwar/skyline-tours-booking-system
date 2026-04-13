/**
 * Admin dashboard: tab layout for operational roles only (super_admin, manager, receptionist).
 * Tab visibility and initial route come from dashboard.config (role-based).
 * Staff / housekeeping / maintenance use (staff) instead.
 */
import { useEffect, useMemo } from "react";

import { ActivityIndicator, useWindowDimensions, View } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { AdminHeader } from "@/components/layout/AdminHeader";
import {
  getAdminInitialRouteName,
  getAdminTabScreenNamesForRole,
  getRedirectPath,
  isAdminOperationalUser,
  isStaffPortalUser,
  resolveRoleFromUser,
} from "@/config/dashboard.config";
import { useAuthStoreHydrated } from "@/hooks/useAuthStoreHydrated";
import { useAuthStore } from "@/store/authStore";
import { useIncidentStore } from "@/store/incidentStore";

export default function AdminLayout() {
  const { t } = useTranslation();
  const router = useRouter();
  const authHydrated = useAuthStoreHydrated();
  const user = useAuthStore((s) => s.user);
  const unresolvedIncidents = useIncidentStore((s) => s.incidents.filter((i) => !i.resolved).length);
  const { width } = useWindowDimensions();
  const iconsOnly = width < 400;

  const roleKey = useMemo(() => (user ? resolveRoleFromUser(user) : "customer"), [user]);
  const allowed = useMemo(
    () => (user ? getAdminTabScreenNamesForRole(roleKey, user) : new Set<string>()),
    [user, roleKey]
  );

  const tabHref = (name: string) => (allowed.has(name) ? undefined : null);

  useEffect(() => {
    if (!authHydrated) return;
    if (!user) {
      router.replace("/(auth)/login");
      return;
    }
    if (isStaffPortalUser(user)) {
      router.replace(getRedirectPath(roleKey));
      return;
    }
    if (!isAdminOperationalUser(user)) {
      router.replace("/(tabs)");
    }
  }, [user, router, authHydrated, roleKey]);

  if (!authHydrated) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#ffffff" }}>
        <ActivityIndicator size="large" color="#1e40af" />
      </View>
    );
  }

  return (
    <Tabs
      initialRouteName={getAdminInitialRouteName(roleKey)}
      screenOptions={{
        headerShown: true,
        header: () => <AdminHeader />,
        tabBarActiveTintColor: "#1e40af",
        tabBarInactiveTintColor: "#9ca3af",
        tabBarShowLabel: !iconsOnly,
        tabBarItemStyle: iconsOnly ? { minWidth: 44 } : undefined,
        tabBarStyle: {
          borderTopWidth: 1,
          borderTopColor: "#f3f4f6",
          backgroundColor: "#ffffff",
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          href: tabHref("index"),
          title: t("admin.dashboard"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="view-dashboard-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="dashboard"
        options={{
          href: tabHref("dashboard"),
          title: t("admin.dashboard"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="monitor-dashboard" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="users"
        options={{
          href: tabHref("users"),
          title: t("admin.users"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-group-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="user-types"
        options={{
          href: tabHref("user-types"),
          title: t("admin.user_types"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="shield-account-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="rooms"
        options={{
          href: tabHref("rooms"),
          title: t("admin.rooms"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="bed-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="reservations"
        options={{
          href: tabHref("reservations"),
          title: t("admin.reservations"),
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="calendar-check-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen name="bookings" options={{ href: null }} />
      <Tabs.Screen
        name="reports"
        options={{
          href: tabHref("reports"),
          title: t("admin.reports"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="chart-bar" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="system-health"
        options={{
          href: tabHref("system-health"),
          title: t("admin.system_health", { defaultValue: "System" }),
          tabBarBadge:
            allowed.has("system-health") && unresolvedIncidents > 0
              ? unresolvedIncidents > 99
                ? "99+"
                : unresolvedIncidents
              : undefined,
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="heart-pulse" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="door-locks"
        options={{
          href: tabHref("door-locks"),
          title: t("admin.door_locks.title"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="lock-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          href: tabHref("settings"),
          title: t("admin.settings"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="cog-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="staff"
        options={{
          href: tabHref("staff"),
          title: t("admin.staff", { defaultValue: "Staff" }),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="badge-account-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="maintenance"
        options={{
          href: tabHref("maintenance"),
          title: t("admin.maintenance_tab", { defaultValue: "Maintenance" }),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="hammer-wrench" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen name="customers" options={{ href: null }} />
      <Tabs.Screen name="roles" options={{ href: null }} />
    </Tabs>
  );
}
