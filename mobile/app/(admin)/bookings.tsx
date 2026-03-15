/**
 * Admin Bookings: list, filters, search, export. Styled with adminStyles + animations.
 */
import React, { useState } from "react";
import { View, Text, FlatList, Pressable, RefreshControl, I18nManager, ActivityIndicator, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { getAdminBookings } from "@/services/admin.service";
import { SearchBar, Button, Modal } from "@/components/ui";
import { colors } from "@/components/ui/theme";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { adminStyles } from "@/styles/adminStyles";

const STATUS_OPTIONS = ["all", "confirmed", "cancelled", "completed"] as const;

export default function AdminBookingsScreen() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [bookingsPage, setBookingsPage] = useState(1);
  const [detailBooking, setDetailBooking] = useState<any>(null);
  const pageSize = 20;
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? "row-reverse" as const : "row";

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["admin", "bookings", "list", search, statusFilter, bookingsPage],
    queryFn: () => getAdminBookings({ page: bookingsPage, page_size: pageSize, search: search || undefined, booking_status: statusFilter }),
  });

  const bookings = data?.results ?? [];

  return (
    <View style={adminStyles.screen}>
      <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
        {STATUS_OPTIONS.map((s) => {
          const active = (s === "all" && !statusFilter) || statusFilter === s;
          return (
            <Pressable
              key={s}
              onPress={() => setStatusFilter(s === "all" ? undefined : s)}
              style={[adminStyles.filterChip, active ? adminStyles.filterChipActive : adminStyles.filterChipInactive]}
            >
              <Text style={[adminStyles.filterChipText, active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive]}>
                {s === "all" ? t("bookings.all") : s}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={adminStyles.searchBarWrap}>
        <SearchBar value={search} onChangeText={setSearch} placeholder={t("common.search")} />
      </View>
      {data?.count != null && (
        <Text style={[adminStyles.statLabel, { marginBottom: 8 }]}>{t("admin.total_count", { defaultValue: "Total" })}: {data.count}</Text>
      )}
      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <>
          <FlatList
            data={bookings}
            keyExtractor={(item) => String(item.id ?? item.booking_reference)}
            contentContainerStyle={adminStyles.scrollContent}
            refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} colors={[colors.primary]} />}
            ListEmptyComponent={
              <View style={adminStyles.emptyState}>
                <Text style={adminStyles.emptyStateText}>No bookings</Text>
              </View>
            }
            renderItem={({ item, index }: { item: any; index: number }) => (
              <FadeInViewDelayed delayMs={Math.min(index * 40, 200)}>
                <Pressable
                  style={[adminStyles.card, { flexDirection: rowDir }]}
                  onPress={() => setDetailBooking(item)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>{item.booking_reference}</Text>
                    <Text style={adminStyles.statLabel}>
                      {item.room?.room_number ?? item.room} · {item.check_in_date} – {item.check_out_date}
                    </Text>
                    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8, gap: 8 }}>
                      <Text style={[adminStyles.filterChipText, { color: colors.primary }]}>${item.total_price}</Text>
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{item.booking_status}</Text>
                      </View>
                    </View>
                  </View>
                </Pressable>
              </FadeInViewDelayed>
            )}
          />
          {data && (data.next || data.previous) && (
            <View style={[styles.paginationRow, { flexDirection: rowDir }]}>
              <Button title={t("common.previous", { defaultValue: "Previous" })} variant="outline" size="sm" onPress={() => setBookingsPage((p) => Math.max(1, p - 1))} disabled={!data.previous} />
              <Text style={adminStyles.statLabel}>{bookingsPage} / {Math.max(1, Math.ceil((data.count ?? 0) / pageSize))}</Text>
              <Button title={t("common.next", { defaultValue: "Next" })} variant="outline" size="sm" onPress={() => setBookingsPage((p) => p + 1)} disabled={!data.next} />
            </View>
          )}
        </>
      )}

      <Modal
        visible={!!detailBooking}
        onClose={() => setDetailBooking(null)}
        title={detailBooking?.booking_reference ?? t("admin.booking_detail", { defaultValue: "Booking detail" })}
      >
        {detailBooking && (
          <View style={styles.detailBody}>
            <Text style={adminStyles.statLabel}>Room: {detailBooking.room?.room_number ?? detailBooking.room ?? "—"}</Text>
            <Text style={adminStyles.statLabel}>Check-in: {detailBooking.check_in_date}</Text>
            <Text style={adminStyles.statLabel}>Check-out: {detailBooking.check_out_date}</Text>
            <Text style={adminStyles.statLabel}>Total: ${detailBooking.total_price}</Text>
            <Text style={adminStyles.statLabel}>Status: {detailBooking.booking_status}</Text>
            {detailBooking.guest_email != null && <Text style={adminStyles.statLabel}>Guest: {detailBooking.guest_email}</Text>}
            <Button title={t("common.close")} variant="outline" onPress={() => setDetailBooking(null)} style={{ marginTop: 16 }} />
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  paginationRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 12 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: colors.gray100,
  },
  badgeText: { fontSize: 12, fontWeight: "600", color: colors.gray700 },
  detailBody: { paddingVertical: 8 },
});
