/**
 * Admin dashboard: separate tab-based layout. Only admin roles (or is_staff) can access.
 * Tabs: Dashboard, Users, Rooms, Bookings, Reports, Settings.
 * Header: AdminHeader on all tabs – logo, LanguageSwitcher (EN/AR/UR), notifications, profile menu.
 * Language choice persists (AsyncStorage) and applies app-wide; RTL for Arabic.
 */
import { useEffect } from "react";
import { Tabs, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/authStore";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { AdminHeader } from "@/components/layout/AdminHeader";

const ADMIN_ROLES = ["super_admin", "manager", "receptionist"];

export default function AdminLayout() {
  const { t } = useTranslation();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    const role = (user as any)?.role;
    const isStaff = (user as any)?.is_staff === true;
    if (!user || (!ADMIN_ROLES.includes(role) && !isStaff)) {
      router.replace("/(tabs)");
    }
  }, [user, router]);

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        header: () => <AdminHeader />,
        tabBarActiveTintColor: "#1e40af",
        tabBarInactiveTintColor: "#9ca3af",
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
          title: t("admin.dashboard"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="view-dashboard-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="users"
        options={{
          title: t("admin.users"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-group-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="rooms"
        options={{
          title: t("admin.rooms"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="bed-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: t("admin.bookings"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="calendar-check-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: t("admin.reports"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="chart-bar" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="system-health"
        options={{
          title: t("admin.system_health", { defaultValue: "System" }),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="heart-pulse" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t("admin.settings"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="cog-outline" size={size} color={color} />
          ),
        }}
      />
      {/* Hidden from tab bar; reachable by direct nav if needed */}
      <Tabs.Screen name="dashboard" options={{ href: null }} />
      <Tabs.Screen name="customers" options={{ href: null }} />
      <Tabs.Screen name="roles" options={{ href: null }} />
    </Tabs>
  );
}
