/**
 * Admin Dashboard Home: welcome, stats, quick actions, alerts, occupancy, recent reservations, system health.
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
  Platform,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors } from "@/components/ui/theme";
import {
  getDashboardStats,
  getTodayStats,
  getOccupancyRate,
  getAdminReservations,
  getSystemHealth,
} from "@/services/admin.service";
import { useAuthStore } from "@/store/authStore";
import { adminStyles } from "@/styles/adminStyles";
import { formatCurrency } from "@/utils/currency";
import { useAuthStoreHydrated } from "@/hooks/useAuthStoreHydrated";

export default function AdminDashboardHome() {
  const { t } = useTranslation();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const authHydrated = useAuthStoreHydrated();
  const queriesEnabled = authHydrated && !!token;
  const isRTL = I18nManager.isRTL;

  const refetchOnFocus = Platform.OS !== "web";
  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: getDashboardStats,
    enabled: queriesEnabled,
    staleTime: 60_000,
    refetchOnWindowFocus: refetchOnFocus,
  });
  const { data: today, isLoading: todayLoading, refetch: refetchToday } = useQuery({
    queryKey: ["admin", "today"],
    queryFn: getTodayStats,
    enabled: queriesEnabled,
    staleTime: 60_000,
    refetchOnWindowFocus: refetchOnFocus,
  });
  const { data: occupancyData, refetch: refetchOccupancy } = useQuery({
    queryKey: ["admin", "occupancy-rate"],
    queryFn: getOccupancyRate,
    enabled: queriesEnabled,
    staleTime: 60_000,
    refetchOnWindowFocus: refetchOnFocus,
  });
  const { data: recentReservations, refetch: refetchReservations } = useQuery({
    queryKey: ["admin", "reservations", "recent"],
    queryFn: () => getAdminReservations({ page_size: 10 }),
    enabled: queriesEnabled,
    staleTime: 60_000,
    refetchOnWindowFocus: refetchOnFocus,
  });
  const { data: health, refetch: refetchHealth } = useQuery({
    queryKey: ["admin", "system-health", "summary"],
    queryFn: getSystemHealth,
    staleTime: 30_000,
    enabled: queriesEnabled,
    refetchOnWindowFocus: refetchOnFocus,
  });

  const loading = statsLoading || todayLoading;
  const [refreshing, setRefreshing] = React.useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      refetchStats(),
      refetchToday(),
      refetchOccupancy(),
      refetchReservations(),
      refetchHealth(),
    ]);
    setRefreshing(false);
  };

  const rowDir = isRTL ? "row-reverse" as const : "row";
  const displayName =
    [user?.firstname ?? user?.first_name, user?.lastname ?? user?.last_name].filter(Boolean).join(" ") ||
    user?.email ||
    "Admin";
  const roleLabel = (user as any)?.role ?? "admin";

  if (!authHydrated) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!token) {
    return (
      <View style={styles.loadingWrap}>
        <MaterialCommunityIcons name="account-key-outline" size={40} color={colors.gray600} />
        <Text style={{ marginTop: 12, textAlign: "center", color: colors.gray600, paddingHorizontal: 24 }}>
          {t("admin.door_locks.sign_in_hint", { defaultValue: "Sign in to load the dashboard." })}
        </Text>
      </View>
    );
  }

  if (loading && !stats) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const byRoomType = occupancyData?.by_room_type ?? [];
  const recent = recentReservations?.results ?? [];

  const statCards: { icon: "door-open" | "login" | "logout" | "cash" | "calendar-month" | "calendar-clock"; value: string; label: string; sub: string; color: string; delay: number; route: string }[] = [
    {
      icon: "door-open",
      value: String(stats?.total_rooms ?? 0),
      label: t("admin.total_rooms"),
      sub: t("admin.stat_sub_occupancy", { pct: stats?.occupancy_rate ?? 0 }),
      color: colors.primary,
      delay: 0,
      route: "/(admin)/rooms",
    },
    { icon: "login", value: String(today?.check_ins ?? 0), label: t("admin.check_ins"), sub: "", color: colors.success, delay: 50, route: "/(admin)/reservations" },
    { icon: "logout", value: String(today?.check_outs ?? 0), label: t("admin.check_outs"), sub: "", color: colors.warning, delay: 100, route: "/(admin)/reservations" },
    { icon: "cash", value: formatCurrency(stats?.revenue ?? 0), label: t("admin.revenue_today"), sub: "", color: colors.primary, delay: 150, route: "/(admin)/reports" },
    { icon: "calendar-month", value: formatCurrency(stats?.revenue ?? 0), label: t("admin.revenue_month"), sub: "", color: colors.primary, delay: 200, route: "/(admin)/reports" },
    {
      icon: "calendar-clock",
      value: String(stats?.todays_reservations ?? stats?.todays_bookings ?? 0),
      label: t("admin.todays_reservations_short"),
      sub: t("admin.new_reservations_today", {
        count: today?.new_reservations ?? today?.new_bookings ?? 0,
        defaultValue: "{{count}} new today",
      }),
      color: colors.info,
      delay: 250,
      route: "/(admin)/reservations",
    },
  ];

  const quickActions = [
    { label: t("admin.add_room"), icon: "bed" as const, route: "/(admin)/rooms" },
    { label: t("admin.new_reservation"), icon: "calendar-plus" as const, route: "/(admin)/reservations" },
    { label: t("admin.check_in_guest"), icon: "login" as const, route: "/(admin)/reservations" },
    { label: t("admin.check_out_guest"), icon: "logout" as const, route: "/(admin)/reservations" },
    { label: t("admin.generate_report"), icon: "chart-bar" as const, route: "/(admin)/reports" },
    { label: t("alerts.pending_reviews"), icon: "clipboard-list-outline" as const, route: "/(admin)/reservations" },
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
        <Text style={styles.welcome}>{t("admin.dashboard_welcome", { name: displayName })}</Text>
        <Text style={styles.role}>{t("admin.dashboard_role", { role: roleLabel })}</Text>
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

      <Text style={adminStyles.sectionTitle}>{t("admin.quick_actions")}</Text>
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
        <Text style={adminStyles.sectionTitle}>{t("admin.alerts_section")}</Text>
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
          <Text style={adminStyles.sectionTitle}>{t("admin.occupancy_by_type_title")}</Text>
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
          <Text style={adminStyles.sectionTitle}>{t("admin.recent_reservations")}</Text>
          <Button title={t("admin.reservations")} variant="outline" size="sm" onPress={() => router.push("/(admin)/reservations")} />
        </View>
        <View style={adminStyles.card}>
          {recent.length === 0 ? (
            <View style={adminStyles.emptyState}>
              <Text style={adminStyles.emptyStateText}>{t("admin.no_recent_reservations")}</Text>
            </View>
          ) : (
            recent.slice(0, 10).map((r: (typeof recent)[number], idx: number) => (
              <Pressable
                key={r.id ?? r.reservation_reference ?? r.booking_reference}
                onPress={() => router.push(`/(admin)/reservations/${r.id}`)}
                style={[adminStyles.listItem, idx === Math.min(9, recent.length - 1) && adminStyles.listItemLast]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={adminStyles.filterChipText}>
                    {r.reservation_reference ?? r.booking_reference ?? `RES-${String(r.id).padStart(8, "0")}`}
                  </Text>
                  <Text style={adminStyles.statLabel}>
                    {r.room?.room_number ?? r.room_id} · {r.check_in_date ?? r.check_in} – {r.check_out_date ?? r.check_out}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={[adminStyles.filterChipText, { color: colors.primary }]}>
                    {formatCurrency(r.total_price ?? r.total_payment)}
                  </Text>
                  <Text style={adminStyles.statLabel}>{r.reservation_status ?? r.booking_status ?? "—"}</Text>
                </View>
              </Pressable>
            ))
          )}
        </View>
      </View>

      <View style={{ marginTop: 24 }}>
        <Text style={adminStyles.sectionTitle}>{t("admin.system_health_summary")}</Text>
        <View style={adminStyles.card}>
          <View style={[adminStyles.listItem, adminStyles.listItemLast]}>
            <Text style={adminStyles.statLabel}>{t("system_health.database")}</Text>
            <View style={!health ? styles.healthBadgeNeutral : health.database?.online ? styles.healthBadge : styles.healthBadgeBad}>
              <Text style={!health ? styles.healthTextNeutral : health.database?.online ? styles.healthText : styles.healthTextBad}>
                {!health ? "—" : health.database?.online ? t("system_health.online") : t("system_health.offline")}
              </Text>
            </View>
          </View>
          <View style={[adminStyles.listItem, adminStyles.listItemLast]}>
            <Text style={adminStyles.statLabel}>{t("system_health.api")}</Text>
            <View style={!health ? styles.healthBadgeNeutral : health.api?.online !== false ? styles.healthBadge : styles.healthBadgeBad}>
              <Text style={!health ? styles.healthTextNeutral : health.api?.online !== false ? styles.healthText : styles.healthTextBad}>
                {!health ? "—" : health.api?.online !== false ? t("system_health.online") : t("system_health.offline")}
              </Text>
            </View>
          </View>
          <View style={[adminStyles.listItem, adminStyles.listItemLast]}>
            <Text style={adminStyles.statLabel}>{t("system_health.redis")}</Text>
            <View style={!health ? styles.healthBadgeNeutral : health.redis?.online ? styles.healthBadge : styles.healthBadgeBad}>
              <Text style={!health ? styles.healthTextNeutral : health.redis?.online ? styles.healthText : styles.healthTextBad}>
                {!health
                  ? "—"
                  : health.redis?.online
                    ? health.redis.backend === "locmem"
                      ? t("system_health.redis_local_cache")
                      : t("system_health.online")
                    : t("system_health.offline")}
              </Text>
            </View>
          </View>
          <View style={[adminStyles.listItem, adminStyles.listItemLast]}>
            <Text style={adminStyles.statLabel}>{t("system_health.celery")}</Text>
            <View
              style={
                !health
                  ? styles.healthBadgeNeutral
                  : health.celery?.broker_reachable === false
                    ? styles.healthBadgeBad
                    : health.celery?.online
                      ? styles.healthBadge
                      : styles.healthBadgeWarn
              }
            >
              <Text
                style={
                  !health
                    ? styles.healthTextNeutral
                    : health.celery?.broker_reachable === false
                      ? styles.healthTextBad
                      : health.celery?.online
                        ? styles.healthText
                        : styles.healthTextWarn
                }
              >
                {!health
                  ? "—"
                  : health.celery?.broker_reachable === false
                    ? t("admin.health_celery_broker_down")
                    : health.celery?.online
                      ? t("admin.health_celery_workers", { count: health.celery.workers_online ?? 0 })
                      : t("admin.health_celery_no_worker")}
              </Text>
            </View>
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
  healthBadgeBad: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: "#fee2e2" },
  healthTextBad: { fontSize: 12, fontWeight: "600", color: "#991b1b" },
  healthBadgeWarn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: "#fef3c7" },
  healthTextWarn: { fontSize: 12, fontWeight: "600", color: "#92400e" },
  healthBadgeNeutral: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: "#f3f4f6" },
  healthTextNeutral: { fontSize: 12, fontWeight: "600", color: "#6b7280" },
});
