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
  ScrollView,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import Animated, { FadeIn, FadeInUp } from "react-native-reanimated";

import { ReservationCard, Button, SearchBar } from "@/components/ui";
import { FadeInView, FadeInViewDelayed, SlideUpViewDelayed } from "@/components/ui/Animated";
import { colors, spacing, radius, shadows, typography } from "@/components/ui/theme";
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
            name="calendar-star"
            size={isNarrow ? 52 : 64}
            color={colors.primary}
          />
        </View>
        <FadeInViewDelayed delayMs={120}>
          <Text style={styles.emptyTitle}>{t("bookings.no_bookings")}</Text>
        </FadeInViewDelayed>
        <FadeInViewDelayed delayMs={180}>
          <Text style={styles.emptySubtitle}>{t("bookings.no_bookings_subtitle")}</Text>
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
  const { width: winW } = useWindowDimensions();
  const maxContent = Math.min(640, Math.max(320, winW - spacing[4] * 2));
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [search, setSearch] = useState("");

  const {
    data,
    isLoading,
    isRefetching,
    refetch,
    isError,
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
    <Animated.View entering={FadeInUp.delay(Math.min(index, 8) * 45).duration(320)} style={styles.cardWrap}>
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
      <View style={[styles.hero, { maxWidth: maxContent }, styles.alignCenter]}>
        <Animated.View entering={FadeIn.duration(280)}>
          <View style={styles.heroIconRing}>
            <MaterialCommunityIcons name="calendar-check" size={28} color={colors.primary} />
          </View>
        </Animated.View>
        <Text style={[styles.heroSubtitle, isRTL && styles.textRTL]}>{t("bookings.hero_subtitle")}</Text>
      </View>

      <FadeInView style={[styles.tabsSection, { maxWidth: maxContent }, styles.alignCenter]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.tabsScroll, isRTL && styles.tabsScrollRTL]}
        >
          {TABS.map(({ key, labelKey }) => (
            <Pressable
              key={key}
              onPress={() => setActiveTab(key)}
              style={({ pressed }) => [
                styles.tab,
                activeTab === key ? styles.tabActive : styles.tabInactive,
                pressed && styles.tabPressed,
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
        </ScrollView>
      </FadeInView>

      <FadeInView style={[styles.searchCard, { maxWidth: maxContent }, styles.alignCenter]}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder={t("bookings.search_hint")}
          accessibilityLabel={t("common.search")}
        />
      </FadeInView>

      {isLoading ? (
        <FadeInView style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>{t("common.loading")}</Text>
        </FadeInView>
      ) : isError ? (
        <FadeInView style={styles.errorFull}>
          <View style={styles.errorIconWrap}>
            <MaterialCommunityIcons name="cloud-off-outline" size={40} color={colors.error} />
          </View>
          <Text style={styles.errorFullTitle}>{t("bookings.load_error")}</Text>
          <Pressable
            onPress={() => refetch()}
            style={({ pressed }) => [styles.errorRetry, pressed && { opacity: 0.92 }]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="refresh" size={20} color={colors.white} />
            <Text style={styles.errorRetryText}>{t("common.retry")}</Text>
          </Pressable>
        </FadeInView>
      ) : (
        <View style={styles.listOuter}>
          <FlatList
            data={filtered}
            keyExtractor={(item) => String(item.id)}
            style={[styles.listFlat, { maxWidth: maxContent }]}
            contentContainerStyle={filtered.length === 0 ? styles.listEmpty : styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={isRefetching && !isLoading}
                onRefresh={() => refetch()}
                colors={[colors.primary]}
                tintColor={colors.primary}
              />
            }
            ListEmptyComponent={<EmptyState onBrowseRooms={handleBrowseRooms} t={t} />}
            renderItem={renderItem}
            showsVerticalScrollIndicator={false}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.gray100,
  },
  alignCenter: {
    alignSelf: "center",
    width: "100%",
  },
  listOuter: {
    flex: 1,
    width: "100%",
    alignItems: "center",
  },
  listFlat: {
    width: "100%",
    flex: 1,
  },
  hero: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
    paddingBottom: spacing[3],
    alignItems: "center",
  },
  heroIconRing: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing[3],
    ...shadows.sm,
  },
  heroSubtitle: {
    ...typography.sm,
    color: colors.gray600,
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 320,
  },
  textRTL: { writingDirection: "rtl", textAlign: "center" },
  tabsSection: {
    paddingHorizontal: spacing[4],
    marginBottom: spacing[2],
  },
  tabsScroll: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 4,
    paddingRight: spacing[4],
  },
  tabsScrollRTL: {
    flexDirection: "row-reverse",
    paddingRight: 0,
    paddingLeft: spacing[4],
  },
  tab: {
    paddingHorizontal: spacing[5],
    paddingVertical: 12,
    borderRadius: radius.full,
    minHeight: 44,
    justifyContent: "center",
  },
  tabActive: {
    backgroundColor: colors.primary,
    ...shadows.sm,
  },
  tabInactive: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabPressed: { opacity: 0.9 },
  tabText: {
    ...typography.sm,
    fontWeight: "800",
  },
  tabTextActive: { color: colors.white },
  tabTextInactive: { color: colors.gray700 },
  searchCard: {
    paddingHorizontal: spacing[4],
    marginBottom: spacing[2],
  },
  errorFull: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[10],
    gap: spacing[4],
  },
  errorIconWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.error + "18",
    alignItems: "center",
    justifyContent: "center",
  },
  errorFullTitle: {
    ...typography.base,
    fontWeight: "600",
    color: colors.gray700,
    textAlign: "center",
    lineHeight: 24,
    maxWidth: 320,
  },
  errorRetry: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: spacing[2],
    paddingHorizontal: spacing[6],
    paddingVertical: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    minWidth: 160,
    justifyContent: "center",
  },
  errorRetryText: { color: colors.white, fontWeight: "800", fontSize: 16 },
  loadingWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: spacing[4],
  },
  loadingText: {
    ...typography.base,
    color: colors.gray500,
  },
  listEmpty: { flex: 1 },
  listContent: {
    padding: spacing[4],
    paddingBottom: spacing[12],
    flexGrow: 1,
  },
  cardWrap: { marginBottom: spacing[4] },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[10],
    minHeight: 360,
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: radius["2xl"],
    paddingVertical: spacing[8],
    paddingHorizontal: spacing[6],
    alignItems: "center",
    maxWidth: 400,
    width: "100%",
    borderWidth: 1,
    borderColor: colors.border,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 12px 40px rgba(30, 58, 138, 0.1)" }
      : { elevation: 3, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12 }),
  },
  emptyIconWrap: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.primaryLight + "22",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing[6],
  },
  emptyTitle: {
    ...typography.xl,
    fontWeight: "800",
    color: colors.gray900,
    marginBottom: spacing[2],
    textAlign: "center",
  },
  emptySubtitle: {
    ...typography.base,
    color: colors.gray500,
    textAlign: "center",
    marginBottom: spacing[8],
    paddingHorizontal: spacing[4],
    lineHeight: 24,
  },
  emptyCta: {
    width: "100%",
    minHeight: 52,
  },
  rowReverse: { flexDirection: "row-reverse" },
});
