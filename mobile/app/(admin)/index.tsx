/**
 * Admin Dashboard Home: welcome, stats, quick actions, alerts, occupancy, recent bookings, system health.
 */
import React from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  I18nManager,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
} from "react-native";
import { useTranslation } from "react-i18next";
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import {
  getDashboardStats,
  getTodayStats,
  getOccupancyRate,
  getAdminBookings,
} from "@/services/admin.service";
import { colors } from "@/components/ui/theme";
import { Button } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { adminStyles } from "@/styles/adminStyles";
import { useAuthStore } from "@/store/authStore";

export default function AdminDashboardHome() {
  const { t } = useTranslation();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isRTL = I18nManager.isRTL;

  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: getDashboardStats,
  });
  const { data: today, isLoading: todayLoading } = useQuery({
    queryKey: ["admin", "today"],
    queryFn: getTodayStats,
  });
  const { data: occupancyData } = useQuery({
    queryKey: ["admin", "occupancy-rate"],
    queryFn: getOccupancyRate,
  });
  const { data: recentBookings, refetch: refetchBookings } = useQuery({
    queryKey: ["admin", "bookings", "recent"],
    queryFn: () => getAdminBookings({ page_size: 10 }),
  });

  const loading = statsLoading || todayLoading;
  const [refreshing, setRefreshing] = React.useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetchStats(), refetchBookings()]);
    setRefreshing(false);
  };

  const rowDir = isRTL ? "row-reverse" as const : "row";
  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(" ") || user?.email || "Admin";
  const roleLabel = (user as any)?.role ?? "admin";

  if (loading && !stats) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const byRoomType = occupancyData?.by_room_type ?? [];
  const recent = recentBookings?.results ?? [];

  const statCards: { icon: "door-open" | "login" | "logout" | "cash" | "calendar-month" | "calendar-clock"; value: string; label: string; sub: string; color: string; delay: number; route: string }[] = [
    { icon: "door-open", value: String(stats?.total_rooms ?? 0), label: t("admin.total_rooms"), sub: `${stats?.occupancy_rate ?? 0}% occupancy`, color: colors.primary, delay: 0, route: "/(admin)/rooms" },
    { icon: "login", value: String(today?.check_ins ?? 0), label: t("admin.check_ins"), sub: "", color: colors.success, delay: 50, route: "/(admin)/bookings" },
    { icon: "logout", value: String(today?.check_outs ?? 0), label: t("admin.check_outs"), sub: "", color: colors.warning, delay: 100, route: "/(admin)/bookings" },
    { icon: "cash", value: `$${stats?.revenue ?? "0"}`, label: t("admin.revenue_today"), sub: "", color: colors.primary, delay: 150, route: "/(admin)/reports" },
    { icon: "calendar-month", value: `$${stats?.revenue ?? "0"}`, label: t("admin.revenue_month"), sub: "", color: colors.primary, delay: 200, route: "/(admin)/reports" },
    { icon: "calendar-clock", value: String(stats?.todays_bookings ?? 0), label: "Pending bookings", sub: "", color: colors.info, delay: 250, route: "/(admin)/bookings" },
  ];

  const quickActions = [
    { label: t("admin.add_room"), icon: "bed" as const, route: "/(admin)/rooms" },
    { label: t("admin.new_booking"), icon: "calendar-plus" as const, route: "/(admin)/bookings" },
    { label: t("admin.check_in_guest"), icon: "login" as const, route: "/(admin)/bookings" },
    { label: t("admin.check_out_guest"), icon: "logout" as const, route: "/(admin)/bookings" },
    { label: t("admin.generate_report"), icon: "chart-bar" as const, route: "/(admin)/reports" },
    { label: t("alerts.pending_reviews"), icon: "clipboard-list-outline" as const, route: "/(admin)/bookings" },
  ];

  return (
    <ScrollView
      style={adminStyles.screen}
      contentContainerStyle={adminStyles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
      }
    >
      <FadeInViewDelayed>
        <Text style={styles.welcome}>Welcome, {displayName}</Text>
        <Text style={styles.role}>{roleLabel}</Text>
      </FadeInViewDelayed>

      <View style={[styles.statRow, { flexDirection: rowDir }]}>
        {statCards.map((s, i) => (
          <Pressable key={i} onPress={() => router.push(s.route as any)} style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}>
            <FadeInViewDelayed delayMs={s.delay} style={adminStyles.statCard}>
              <MaterialCommunityIcons name={s.icon} size={24} color={s.color} />
              <Text style={adminStyles.statValue}>{s.value}</Text>
              <Text style={adminStyles.statLabel}>{s.label}</Text>
              {s.sub ? <Text style={adminStyles.statLabel}>{s.sub}</Text> : null}
            </FadeInViewDelayed>
          </Pressable>
        ))}
      </View>

      <Text style={adminStyles.sectionTitle}>Quick actions</Text>
      <View style={[styles.quickGrid, { flexDirection: rowDir }]}>
        {quickActions.map((a, i) => (
          <Pressable
            key={i}
            style={styles.quickCard}
            onPress={() => router.push(a.route as any)}
          >
            <MaterialCommunityIcons name={a.icon} size={22} color={colors.primary} />
            <Text style={styles.quickLabel} numberOfLines={2}>{a.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={{ marginBottom: 24 }}>
        <Text style={adminStyles.sectionTitle}>Alerts</Text>
        {(stats?.occupancy_rate ?? 0) < 30 && (
          <View style={[adminStyles.alertBox, adminStyles.alertWarning]}>
            <MaterialCommunityIcons name="alert" size={20} color={colors.warning} />
            <Text style={[adminStyles.alertText, adminStyles.alertTextWarning]}>{t("alerts.low_occupancy")}</Text>
          </View>
        )}
        <View style={[adminStyles.alertBox, adminStyles.alertInfo]}>
          <MaterialCommunityIcons name="clipboard-list-outline" size={20} color={colors.info} />
          <Text style={[adminStyles.alertText, adminStyles.alertTextInfo]}>{t("alerts.pending_reviews")}</Text>
        </View>
      </View>

      {byRoomType.length > 0 && (
        <View style={{ marginBottom: 24 }}>
          <Text style={adminStyles.sectionTitle}>{t("admin.occupancy_rate")} by type</Text>
          <View style={adminStyles.card}>
            {byRoomType.map((rt: any, idx: number) => (
              <View
                key={rt.room_type_id}
                style={[adminStyles.listItem, idx === byRoomType.length - 1 && adminStyles.listItemLast]}
              >
                <Text style={adminStyles.filterChipText}>{rt.room_type_name}</Text>
                <Text style={[adminStyles.filterChipText, { color: colors.primary }]}>{rt.occupancy_rate}%</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      <View>
        <View style={[styles.sectionHeader, { flexDirection: rowDir }]}>
          <Text style={adminStyles.sectionTitle}>Recent bookings</Text>
          <Button title={t("admin.bookings")} variant="outline" size="sm" onPress={() => router.push("/(admin)/bookings")} />
        </View>
        <View style={adminStyles.card}>
          {recent.length === 0 ? (
            <View style={adminStyles.emptyState}>
              <Text style={adminStyles.emptyStateText}>No recent bookings</Text>
            </View>
          ) : (
            recent.slice(0, 10).map((b: any, idx: number) => (
              <Pressable
                key={b.id ?? b.booking_reference}
                onPress={() => router.push(`/(admin)/bookings?detail=${b.id}`)}
                style={[adminStyles.listItem, idx === Math.min(9, recent.length - 1) && adminStyles.listItemLast]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={adminStyles.filterChipText}>{b.booking_reference}</Text>
                  <Text style={adminStyles.statLabel}>
                    {b.room?.room_number ?? b.room} · {b.check_in_date} – {b.check_out_date}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={[adminStyles.filterChipText, { color: colors.primary }]}>${b.total_price}</Text>
                  <Text style={adminStyles.statLabel}>{b.booking_status}</Text>
                </View>
              </Pressable>
            ))
          )}
        </View>
      </View>

      <View style={{ marginTop: 24 }}>
        <Text style={adminStyles.sectionTitle}>System health</Text>
        <View style={adminStyles.card}>
          <View style={[adminStyles.listItem, adminStyles.listItemLast]}>
            <Text style={adminStyles.statLabel}>Database</Text>
            <View style={styles.healthBadge}><Text style={styles.healthText}>Online</Text></View>
          </View>
          <View style={[adminStyles.listItem, adminStyles.listItemLast]}>
            <Text style={adminStyles.statLabel}>API</Text>
            <View style={styles.healthBadge}><Text style={styles.healthText}>Online</Text></View>
          </View>
          <View style={[adminStyles.listItem, adminStyles.listItemLast]}>
            <Text style={adminStyles.statLabel}>Redis</Text>
            <View style={styles.healthBadge}><Text style={styles.healthText}>—</Text></View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  welcome: { fontSize: 22, fontWeight: "700", color: "#212121", marginBottom: 4 },
  role: { fontSize: 14, color: "#757575", marginBottom: 20 },
  statRow: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 24 },
  quickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 24 },
  quickCard: {
    width: "31%",
    minWidth: 100,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#f3f4f6",
    alignItems: "center",
  },
  quickLabel: { fontSize: 12, fontWeight: "600", color: "#374151", marginTop: 6, textAlign: "center" },
  sectionHeader: { alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  healthBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: "#dcfce7" },
  healthText: { fontSize: 12, fontWeight: "600", color: "#166534" },
});
