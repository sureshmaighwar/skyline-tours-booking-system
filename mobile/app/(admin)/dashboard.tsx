/**
 * Admin Dashboard: stats cards, reservation trend, occupancy by room type, recent reservations, quick actions, alerts.
 * Uses admin API; RTL + i18n. Styled with adminStyles + animations.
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
  Dimensions,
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
  type ReservationTrendPoint,
  getDashboardStats,
  getTodayStats,
  getReservationsTrend,
  getOccupancyRate,
  getAdminReservations,
} from "@/services/admin.service";
import { adminStyles } from "@/styles/adminStyles";
import { formatCurrency } from "@/utils/currency";

function trendPointDateLabel(p: { date?: string | Date }): string {
  const d = p?.date;
  if (d == null) return "";
  const s = typeof d === "string" ? d : d instanceof Date ? d.toISOString().slice(0, 10) : String(d);
  return s.length >= 10 ? s.slice(5, 10) : s;
}

export default function AdminDashboardScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isRTL = I18nManager.isRTL;

  const refetchOnFocus = Platform.OS !== "web";
  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: getDashboardStats,
    staleTime: 60_000,
    refetchOnWindowFocus: refetchOnFocus,
  });
  const { data: today, isLoading: todayLoading, refetch: refetchToday } = useQuery({
    queryKey: ["admin", "today"],
    queryFn: getTodayStats,
    staleTime: 60_000,
    refetchOnWindowFocus: refetchOnFocus,
  });
  const { data: trendData, refetch: refetchTrend } = useQuery({
    queryKey: ["admin", "reservations-trend"],
    queryFn: getReservationsTrend,
    staleTime: 60_000,
    refetchOnWindowFocus: refetchOnFocus,
  });
  const { data: occupancyData, refetch: refetchOccupancy } = useQuery({
    queryKey: ["admin", "occupancy-rate"],
    queryFn: getOccupancyRate,
    staleTime: 60_000,
    refetchOnWindowFocus: refetchOnFocus,
  });
  const { data: recentReservations, refetch: refetchReservations } = useQuery({
    queryKey: ["admin", "reservations", "recent"],
    queryFn: () => getAdminReservations({ page_size: 10 }),
    staleTime: 60_000,
    refetchOnWindowFocus: refetchOnFocus,
  });

  const loading = statsLoading || todayLoading;
  const [refreshing, setRefreshing] = React.useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      refetchStats(),
      refetchToday(),
      refetchReservations(),
      refetchTrend(),
      refetchOccupancy(),
    ]);
    setRefreshing(false);
  };

  const rowDir = isRTL ? "row-reverse" as const : "row";

  if (loading && !stats) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const trend = trendData?.trend ?? [];
  const byRoomType = occupancyData?.by_room_type ?? [];
  const recent = recentReservations?.results ?? [];
  const trendMax = Math.max(1, ...trend.map((p: ReservationTrendPoint) => p.count ?? 0));

  const statCards = [
    { icon: "door-open" as const, value: String(stats?.total_rooms ?? 0), label: t("admin.total_rooms"), color: colors.primary, delay: 0 },
    { icon: "chart-arc" as const, value: `${stats?.occupancy_rate ?? 0}%`, label: t("admin.occupancy_rate"), color: colors.primary, delay: 50 },
    { icon: "login" as const, value: String(today?.check_ins ?? 0), label: t("admin.check_ins"), color: colors.success, delay: 100 },
    { icon: "logout" as const, value: String(today?.check_outs ?? 0), label: t("admin.check_outs"), color: colors.warning, delay: 150 },
    { icon: "cash" as const, value: formatCurrency(stats?.revenue ?? 0), label: t("admin.revenue_today"), color: colors.primary, delay: 200 },
    { icon: "calendar-month" as const, value: formatCurrency(stats?.revenue ?? 0), label: t("admin.revenue_month"), color: colors.primary, delay: 250 },
    {
      icon: "calendar-check" as const,
      value: String(stats?.todays_reservations ?? stats?.todays_bookings ?? 0),
      label: t("admin.todays_reservations"),
      color: colors.info,
      delay: 300,
    },
  ];

  return (
    <ScrollView
      style={adminStyles.screen}
      contentContainerStyle={adminStyles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
      }
    >
      <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
        {(["Today", "Week", "Month", "Year"] as const).map((label) => (
          <View key={label} style={[adminStyles.filterChip, adminStyles.filterChipInactive]}>
            <Text style={[adminStyles.filterChipText, adminStyles.filterChipTextInactive]}>
              {t(`admin.range_${label.toLowerCase()}`, { defaultValue: label })}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.statRow}>
        {statCards.map((s, i) => (
          <FadeInViewDelayed key={i} delayMs={s.delay} style={adminStyles.statCard}>
            <MaterialCommunityIcons name={s.icon} size={24} color={s.color} />
            <Text style={adminStyles.statValue}>{s.value}</Text>
            <Text style={adminStyles.statLabel}>{s.label}</Text>
          </FadeInViewDelayed>
        ))}
      </View>

      {trend.length > 0 && (
        <View style={{ marginBottom: 24 }}>
          <Text style={adminStyles.sectionTitle}>{t("admin.dashboard_trend")}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trendScroll}>
            <View style={[styles.trendBars, { flexDirection: rowDir }]}>
              {trend.slice(-14).map((p: ReservationTrendPoint, i: number) => {
                const c = p.count ?? 0;
                const h = Math.max(6, (c / trendMax) * 96);
                const label = trendPointDateLabel(p);
                return (
                  <View key={`${label}-${i}`} style={styles.trendCol}>
                    <View style={[styles.trendBar, { height: h, backgroundColor: colors.primary }]} />
                    <Text numberOfLines={1} style={[adminStyles.statLabel, styles.trendLabel]}>
                      {label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      )}

      <View style={{ marginBottom: 24 }}>
        <Text style={adminStyles.sectionTitle}>{t("admin.quick_actions")}</Text>
        <View style={[adminStyles.quickActionRow, { flexDirection: rowDir }]}>
          <Button
            title={t("admin.new_reservation", { defaultValue: "New reservation" })}
            variant="primary"
            onPress={() => router.push("/(admin)/reservations")}
            size="md"
          />
          <Button title={t("admin.check_in_guest")} variant="outline" onPress={() => router.push("/(admin)/reservations")} size="md" />
          <Button title={t("admin.check_out_guest")} variant="outline" onPress={() => router.push("/(admin)/reservations")} size="md" />
          <Button title={t("admin.room_maintenance")} variant="outline" onPress={() => router.push("/(admin)/rooms")} size="md" />
          <Button title={t("admin.generate_report")} variant="outline" onPress={() => router.push("/(admin)/reports")} size="md" />
        </View>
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
                key={r.id ?? r.reservation_reference}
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  statRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 24,
  },
  sectionHeader: {
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  trendScroll: { paddingVertical: 8, maxWidth: Dimensions.get("window").width },
  trendBars: { alignItems: "flex-end", gap: 6, minHeight: 112, paddingHorizontal: 4 },
  trendCol: { alignItems: "center", width: 28 },
  trendBar: { width: 14, borderRadius: 3 },
  trendLabel: { fontSize: 9, marginTop: 4, maxWidth: 28 },
});
