/**
 * Admin Dashboard: stats cards, booking trend, occupancy by room type, recent bookings, quick actions, alerts.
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
} from "react-native";
import { useTranslation } from "react-i18next";
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import {
  getDashboardStats,
  getTodayStats,
  getBookingsTrend,
  getOccupancyRate,
  getAdminBookings,
} from "@/services/admin.service";
import { colors } from "@/components/ui/theme";
import { Button } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { adminStyles } from "@/styles/adminStyles";

export default function AdminDashboardScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isRTL = I18nManager.isRTL;

  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: getDashboardStats,
  });
  const { data: today, isLoading: todayLoading } = useQuery({
    queryKey: ["admin", "today"],
    queryFn: getTodayStats,
  });
  const { data: trendData } = useQuery({
    queryKey: ["admin", "bookings-trend"],
    queryFn: getBookingsTrend,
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

  if (loading && !stats) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const trend = trendData?.trend ?? [];
  const byRoomType = occupancyData?.by_room_type ?? [];
  const recent = recentBookings?.results ?? [];

  const statCards = [
    { icon: "door-open" as const, value: String(stats?.total_rooms ?? 0), label: t("admin.total_rooms"), color: colors.primary, delay: 0 },
    { icon: "chart-arc" as const, value: `${stats?.occupancy_rate ?? 0}%`, label: t("admin.occupancy_rate"), color: colors.primary, delay: 50 },
    { icon: "login" as const, value: String(today?.check_ins ?? 0), label: t("admin.check_ins"), color: colors.success, delay: 100 },
    { icon: "logout" as const, value: String(today?.check_outs ?? 0), label: t("admin.check_outs"), color: colors.warning, delay: 150 },
    { icon: "cash" as const, value: `$${stats?.revenue ?? "0"}`, label: t("admin.revenue_today"), color: colors.primary, delay: 200 },
    { icon: "calendar-month" as const, value: `$${stats?.revenue ?? "0"}`, label: t("admin.revenue_month"), color: colors.primary, delay: 250 },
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
        {["Today", "Week", "Month", "Year"].map((label) => (
          <View key={label} style={[adminStyles.filterChip, adminStyles.filterChipInactive]}>
            <Text style={[adminStyles.filterChipText, adminStyles.filterChipTextInactive]}>{label}</Text>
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

      <View style={{ marginBottom: 24 }}>
        <Text style={adminStyles.sectionTitle}>Quick actions</Text>
        <View style={[adminStyles.quickActionRow, { flexDirection: rowDir }]}>
          <Button title={t("admin.new_booking")} variant="primary" onPress={() => router.push("/(admin)/bookings")} size="md" />
          <Button title={t("admin.check_in_guest")} variant="outline" onPress={() => router.push("/(admin)/bookings")} size="md" />
          <Button title={t("admin.check_out_guest")} variant="outline" onPress={() => router.push("/(admin)/bookings")} size="md" />
          <Button title={t("admin.room_maintenance")} variant="outline" onPress={() => router.push("/(admin)/rooms")} size="md" />
          <Button title={t("admin.generate_report")} variant="outline" onPress={() => router.push("/(admin)/reports")} size="md" />
        </View>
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
});
