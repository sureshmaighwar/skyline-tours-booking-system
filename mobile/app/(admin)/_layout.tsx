/**
 * Admin dashboard: tab layout for operational roles only (super_admin, manager, receptionist).
 * Tab visibility and initial route come from dashboard.config (role-based).
 * Staff / housekeeping / maintenance use (staff) instead.
 */
import { useEffect, useMemo } from "react";

import { ActivityIndicator, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { BottomTabBar, type BottomTabBarProps } from "@react-navigation/bottom-tabs";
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
  const insets = useSafeAreaInsets();
  const iconsOnly = width < 420;
  const tinyBar = width < 380;
  const tabItemMinW = tinyBar ? 40 : iconsOnly ? 44 : 56;
  /** Primary navigation moves to AdminHeader slide-in menu (see AdminNavDrawer). */
  const hideBottomTabBar = width < 560;

  const roleKey = useMemo(() => (user ? resolveRoleFromUser(user) : "customer"), [user]);
  const allowed = useMemo(
    () => (user ? getAdminTabScreenNamesForRole(roleKey, user) : new Set<string>()),
    [user, roleKey]
  );

  /**
   * Explicit tab hrefs so nested stacks (e.g. reservations/[id]) do not stick the tab link to a detail URL
   * on web (e.g. /reservations?id=…). See: https://docs.expo.dev/router/advanced/tabs/
   */
  const ADMIN_TAB_PATH: Record<string, string> = {
    index: "/(admin)",
    dashboard: "/(admin)/dashboard",
    users: "/(admin)/users",
    "user-types": "/(admin)/user-types",
    rooms: "/(admin)/rooms",
    "room-types": "/(admin)/room-types",
    buildings: "/(admin)/buildings",
    floors: "/(admin)/floors",
    reservations: "/(admin)/reservations",
    reports: "/(admin)/reports",
    "system-health": "/(admin)/system-health",
    "door-locks": "/(admin)/door-locks",
    settings: "/(admin)/settings",
    maintenance: "/(admin)/maintenance",
    "ota-room-mappings": "/(admin)/ota-room-mappings",
  };

  const tabHref = (name: string) => {
    if (!allowed.has(name)) return null;
    return ADMIN_TAB_PATH[name] ?? undefined;
  };

  const goReservationsRoot = () => {
    router.replace("/(admin)/reservations");
  };

  const goDoorLocksRoot = () => {
    router.replace("/(admin)/door-locks");
  };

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

  const renderTabBar = useMemo(
    () =>
      function RenderTabBar(props: BottomTabBarProps) {
        if (hideBottomTabBar) return null;
        return <BottomTabBar {...props} />;
      },
    [hideBottomTabBar]
  );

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
      tabBar={renderTabBar}
      sceneContainerStyle={{
        flex: 1,
        minHeight: 0,
        width: "100%",
        maxWidth: "100%",
        alignSelf: "stretch",
      }}
      screenOptions={{
        headerShown: true,
        header: () => <AdminHeader />,
        tabBarActiveTintColor: "#1e40af",
        tabBarInactiveTintColor: "#9ca3af",
        tabBarShowLabel: !iconsOnly,
        tabBarItemStyle: {
          minWidth: tabItemMinW,
          paddingHorizontal: tinyBar ? 2 : 4,
        },
        tabBarStyle: {
          borderTopWidth: 1,
          borderTopColor: "#f3f4f6",
          backgroundColor: "#ffffff",
          elevation: 0,
          shadowOpacity: 0,
          paddingTop: 4,
          paddingBottom: Math.max(insets.bottom, 4),
          minHeight: 52 + Math.min(insets.bottom, 20),
        },
        tabBarLabelStyle: { fontSize: tinyBar ? 10 : 11, fontWeight: "600", maxWidth: 72 },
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
      <Tabs.Screen name="room-types" options={{ href: null }} />
      <Tabs.Screen name="buildings" options={{ href: null }} />
      <Tabs.Screen name="floors" options={{ href: null }} />
      <Tabs.Screen
        name="reservations"
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            goReservationsRoot();
          },
        }}
        options={{
          href: tabHref("reservations"),
          title: t("admin.reservations"),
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
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            goDoorLocksRoot();
          },
        }}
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
      {/* Staff management lives under Users → Employees; keep route file for deep links only. */}
      <Tabs.Screen name="staff" options={{ href: null, title: t("admin.staff", { defaultValue: "Staff" }) }} />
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
      <Tabs.Screen
        name="ota-room-mappings"
        options={{
          href: null,
          title: t("admin.ota_room_mappings", { defaultValue: "OTA room mappings" }),
        }}
      />
    </Tabs>
  );
}
