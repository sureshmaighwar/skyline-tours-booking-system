/**
 * Bookings: tabs (Upcoming, Completed, Cancelled), booking cards list, pull to refresh.
 */
import React, { useState } from "react";
import { View, Text, StyleSheet, FlatList, RefreshControl, Pressable } from "react-native";
import { BookingCard } from "@/components/ui";
import { colors, spacing, typography } from "@/components/ui/theme";

type TabKey = "upcoming" | "completed" | "cancelled";
const TABS: { key: TabKey; label: string }[] = [
  { key: "upcoming", label: "Upcoming" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

const PLACEHOLDER_BOOKINGS: { id: number; booking_reference: string; room: number; check_in_date: string; check_out_date: string; total_price: string; booking_status: string; payment_status: string }[] = [];

export default function BookingsScreen() {
  const [activeTab, setActiveTab] = useState<TabKey>("upcoming");
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await new Promise((r) => setTimeout(r, 600));
    setRefreshing(false);
  };

  return (
    <View style={styles.container}>
      <View style={styles.tabs}>
        {TABS.map(({ key, label }) => (
          <Pressable
            key={key}
            style={[styles.tab, activeTab === key && styles.tabActive]}
            onPress={() => setActiveTab(key)}
          >
            <Text style={[styles.tabText, activeTab === key && styles.tabTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={PLACEHOLDER_BOOKINGS}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={PLACEHOLDER_BOOKINGS.length === 0 ? styles.emptyContainer : styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No {activeTab} bookings</Text>
            <Text style={styles.emptySubtitle}>Bookings will appear here.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <BookingCard
            booking={{
              id: item.id,
              uuid: "",
              booking_reference: item.booking_reference,
              room: item.room,
              check_in_date: item.check_in_date,
              check_out_date: item.check_out_date,
              total_price: item.total_price,
              booking_status: item.booking_status,
              payment_status: item.payment_status,
            }}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabs: { flexDirection: "row", padding: spacing[4], gap: spacing[2] },
  tab: {
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[4],
    borderRadius: 8,
    backgroundColor: colors.gray100,
  },
  tabActive: { backgroundColor: colors.primary },
  tabText: { ...typography.sm, fontWeight: "500", color: colors.gray700 },
  tabTextActive: { color: colors.white },
  listContent: { padding: spacing[4], paddingBottom: spacing[8] },
  emptyContainer: { flex: 1 },
  empty: { flex: 1, justifyContent: "center", alignItems: "center", padding: spacing[8] },
  emptyTitle: { ...typography.lg, fontWeight: "600", marginBottom: spacing[2], color: colors.gray800 },
  emptySubtitle: { ...typography.sm, color: colors.gray500 },
});
