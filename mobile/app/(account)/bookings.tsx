/**
 * My Bookings: tabs (All, Upcoming, Completed, Cancelled), search, booking cards.
 * Empty state with Browse Rooms CTA. Animations, polished UI, all buttons wired.
 */
import React, { useState } from "react";

import {
  View,
  Text,
  FlatList,
  RefreshControl,
  Pressable,
  StyleSheet,
  Platform,
  I18nManager,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import Animated, { FadeIn, FadeInUp } from "react-native-reanimated";

import { ReservationCard, Button, SearchBar } from "@/components/ui";
import { FadeInView, FadeInViewDelayed, SlideUpViewDelayed } from "@/components/ui/Animated";
import { colors, spacing } from "@/components/ui/theme";
import { reservationsService } from "@/services/reservations.service";
import type { ReservationWithRoom } from "@/shared";
import { reservationLifecycleStatus } from "@/utils/reservationDisplay";

type TabKey = "all" | "upcoming" | "completed" | "cancelled";
const TABS: { key: TabKey; labelKey: string }[] = [
  { key: "all", labelKey: "bookings.all" },
  { key: "upcoming", labelKey: "bookings.upcoming" },
  { key: "completed", labelKey: "bookings.completed" },
  { key: "cancelled", labelKey: "bookings.cancelled" },
];

function tabKeyForReservation(r: ReservationWithRoom): TabKey {
  const s = reservationLifecycleStatus(r);
  if (s === "cancelled") return "cancelled";
  if (s === "completed") return "completed";
  return "upcoming";
}

function EmptyState({
  onBrowseRooms,
  t,
}: {
  onBrowseRooms: () => void;
  t: (key: string) => string;
}) {
  const { width } = useWindowDimensions();
  const isNarrow = width < 380;
  return (
    <View style={styles.emptyContainer}>
      <SlideUpViewDelayed delayMs={0} style={styles.emptyCard}>
        <View style={styles.emptyIconWrap}>
          <MaterialCommunityIcons
            name="calendar-blank-outline"
            size={isNarrow ? 52 : 60}
            color={colors.primaryLight}
          />
        </View>
        <FadeInViewDelayed delayMs={120}>
          <Text style={styles.emptyTitle}>{t("bookings.no_bookings")}</Text>
        </FadeInViewDelayed>
        <FadeInViewDelayed delayMs={180}>
          <Text style={styles.emptySubtitle}>
            {t("bookings.no_bookings_subtitle")}
          </Text>
        </FadeInViewDelayed>
        <FadeInViewDelayed delayMs={260}>
          <Button
            title={t("home.browse_rooms")}
            variant="primary"
            size="lg"
            onPress={onBrowseRooms}
            style={styles.emptyCta}
          />
        </FadeInViewDelayed>
      </SlideUpViewDelayed>
    </View>
  );
}

export default function BookingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [search, setSearch] = useState("");

  const {
    data,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["reservations", activeTab, search],
    queryFn: () =>
      reservationsService.getAll({
        reservation_status: activeTab,
        search: search.trim() || undefined,
        page_size: 50,
      }),
  });

  const results = data?.results ?? [];
  const filtered =
    activeTab === "all"
      ? results
      : results.filter((b) => tabKeyForReservation(b) === activeTab);

  const isRTL = I18nManager.isRTL;

  const handleBrowseRooms = () => router.push("/(tabs)/rooms");

  const renderItem = ({ item, index }: { item: ReservationWithRoom; index: number }) => (
    <Animated.View
      entering={FadeInUp.delay(index * 50).duration(320)}
      style={styles.cardWrap}
    >
      <ReservationCard
        reservation={item}
        onView={() => router.push(`/(account)/booking/${item.id}`)}
        onCancel={
          tabKeyForReservation(item) === "upcoming"
            ? () => router.push(`/(account)/booking/${item.id}?cancel=1`)
            : undefined
        }
      />
    </Animated.View>
  );

  return (
    <View style={styles.page}>
      <FadeInView style={styles.tabsWrap}>
        <View style={[styles.tabsRow, isRTL && styles.tabsRowRTL]}>
          {TABS.map(({ key, labelKey }) => (
            <Pressable
              key={key}
              onPress={() => setActiveTab(key)}
              style={[
                styles.tab,
                activeTab === key ? styles.tabActive : styles.tabInactive,
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === key }}
              accessibilityLabel={t(labelKey)}
            >
              <Text
                style={[
                  styles.tabText,
                  activeTab === key ? styles.tabTextActive : styles.tabTextInactive,
                ]}
              >
                {t(labelKey)}
              </Text>
            </Pressable>
          ))}
        </View>
      </FadeInView>

      <FadeInView style={styles.searchWrap}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder={t("common.search")}
          accessibilityLabel={t("common.search")}
        />
      </FadeInView>

      {isLoading ? (
        <FadeInView style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>{t("common.loading")}</Text>
        </FadeInView>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={
            filtered.length === 0
              ? styles.listEmpty
              : styles.listContent
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefetching && !isLoading}
              onRefresh={() => refetch()}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState onBrowseRooms={handleBrowseRooms} t={t} />
          }
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.gray50 ?? "#f8fafc",
  },
  tabsWrap: {
    paddingHorizontal: spacing[4] ?? 16,
    paddingTop: spacing[3] ?? 12,
    paddingBottom: spacing[2] ?? 8,
  },
  tabsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2] ?? 8,
  },
  tabsRowRTL: { flexDirection: "row-reverse" },
  tab: {
    paddingHorizontal: spacing[4] ?? 16,
    paddingVertical: spacing[2] ?? 10,
    borderRadius: 12,
    minHeight: 44,
    justifyContent: "center",
  },
  tabActive: {
    backgroundColor: colors.primary,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 2px 8px rgba(30, 64, 175, 0.3)" }
      : { elevation: 2, shadowColor: colors.primary, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.2, shadowRadius: 4 }),
  },
  tabInactive: {
    backgroundColor: colors.gray200 ?? "#e5e7eb",
  },
  tabText: {
    fontSize: 15,
    fontWeight: "600",
  },
  tabTextActive: { color: colors.white },
  tabTextInactive: { color: colors.gray700 ?? "#374151" },
  searchWrap: {
    paddingHorizontal: spacing[4] ?? 16,
    paddingBottom: spacing[3] ?? 12,
  },
  loadingWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: spacing[4] ?? 16,
  },
  loadingText: {
    fontSize: 15,
    color: colors.gray500 ?? "#6b7280",
  },
  listEmpty: { flex: 1 },
  listContent: {
    padding: spacing[4] ?? 16,
    paddingBottom: spacing[10] ?? 40,
  },
  cardWrap: { marginBottom: spacing[4] ?? 16 },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing[6] ?? 24,
    paddingVertical: spacing[10] ?? 40,
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: 24,
    paddingVertical: spacing[8] ?? 32,
    paddingHorizontal: spacing[6] ?? 24,
    alignItems: "center",
    maxWidth: 400,
    width: "100%",
    borderWidth: 1,
    borderColor: colors.border ?? "#e5e7eb",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 4px 24px rgba(30, 64, 175, 0.08)" }
      : { elevation: 2, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 }),
  },
  emptyIconWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: (colors.primaryLight ?? "#3b82f6") + "18",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing[6] ?? 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.gray900 ?? "#111827",
    marginBottom: spacing[2] ?? 8,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 15,
    color: colors.gray500 ?? "#6b7280",
    textAlign: "center",
    marginBottom: spacing[8] ?? 32,
    paddingHorizontal: spacing[4] ?? 16,
    lineHeight: 22,
  },
  emptyCta: {
    width: "100%",
    minHeight: 52,
  },
});
