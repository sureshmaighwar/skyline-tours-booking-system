/**
 * Admin door locks list: stats, search, filter chips, pull-to-refresh.
 */
import React, { useCallback, useMemo, useState } from "react";

import {
  View,
  Text,
  FlatList,
  Pressable,
  RefreshControl,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
  ScrollView,
  Modal,
  Platform,
  InteractionManager,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { isCancelledError, keepPreviousData, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";

import { SearchBar } from "@/components/ui";
import { AnimatedCard, FadeInViewDelayed } from "@/components/ui/Animated";
import { colors, radius, shadows, spacing, typography } from "@/components/ui/theme";
import axios from "axios";

import { getAdminRooms } from "@/services/admin.service";
import {
  getAdminDoorLocks,
  getAdminDoorLockStats,
  getAdminCardLockSyncEvents,
  type AdminDoorLock,
  type CardLockSyncEvent,
} from "@/services/door-locks.service";
import { adminStyles } from "@/styles/adminStyles";
import { edgePaddingX } from "@/styles/responsive";
import { useAuthStoreHydrated } from "@/hooks/useAuthStoreHydrated";
import { useAuthStore } from "@/store/authStore";
import {
  buildCardLockDetailRows,
  eventVisualTone,
  extractPrimaryRoomNo,
  humanizeEventType,
  normalizeRoomNoForMatch,
  summarizePayloadPreview,
  tableIcon,
} from "@/utils/cardlockEventDisplay";
import { getErrorMessage } from "@/utils/errorHandler";

/** Poll interval while screen is focused (ms). */
const POLL_MS = 25_000;
const STALE_MS = 12_000;

/** Desktop: sidebar + full-width lock corridor (no cramped center column). */
const SPLIT_BREAKPOINT = 960;
/** Each lock row: horizontal plaque + metrics vs stacked (mobile). */
const SLAB_WIDE_BREAKPOINT = 520;

function formatShortTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return "";
  }
}

function formatBatteryDisplay(
  level: number | null | undefined,
  t: TFunction
): { label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap } {
  if (level == null || Number.isNaN(Number(level))) {
    return {
      label: t("admin.door_locks.battery_unknown", { defaultValue: "Unknown" }),
      icon: "battery-outline",
    };
  }
  const n = Math.max(0, Math.min(100, Math.round(Number(level))));
  let icon: keyof typeof MaterialCommunityIcons.glyphMap = "battery-high";
  if (n <= 20) icon = "battery-alert";
  else if (n <= 45) icon = "battery-low";
  else if (n <= 70) icon = "battery-medium";
  return { label: `${n}%`, icon };
}

type FilterKey = "all" | "online" | "offline" | "low_battery";

export default function AdminDoorLocksScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isRTL = I18nManager.isRTL;
  const { width } = useWindowDimensions();
  const compact = width < 380;
  const padX = edgePaddingX(width);
  const isWide = width >= 768;
  const showSplit = width >= SPLIT_BREAKPOINT;
  const slabWide = width >= SLAB_WIDE_BREAKPOINT;

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const authHydrated = useAuthStoreHydrated();
  const token = useAuthStore((s) => s.token);
  const queriesEnabled = authHydrated && !!token;

  const connectionParam = useMemo(() => {
    if (filter === "online") return "online";
    if (filter === "offline") return "offline";
    if (filter === "low_battery") return "low_battery";
    return undefined;
  }, [filter]);

  const {
    data: stats,
    isLoading: statsLoading,
    refetch: refetchStats,
  } = useQuery({
    queryKey: ["admin-door-locks-stats"],
    queryFn: getAdminDoorLockStats,
    enabled: queriesEnabled,
    staleTime: STALE_MS,
    retry: 2,
    refetchOnReconnect: true,
    refetchInterval: queriesEnabled ? POLL_MS : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const {
    data: locksData,
    isLoading: locksLoading,
    isRefetching,
    refetch: refetchLocks,
    error: locksError,
    isError: locksIsError,
    dataUpdatedAt,
  } = useQuery({
    queryKey: ["admin-door-locks", search, connectionParam],
    queryFn: () =>
      getAdminDoorLocks({
        search: search.trim() || undefined,
        connection_status: connectionParam,
        page_size: 50,
      }),
    enabled: queriesEnabled,
    staleTime: STALE_MS,
    retry: 2,
    refetchOnReconnect: true,
    placeholderData: keepPreviousData,
    refetchInterval: queriesEnabled ? POLL_MS : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const {
    data: syncData,
    refetch: refetchSync,
    isError: syncIsError,
    error: syncError,
    isFetching: syncFetching,
  } = useQuery({
    queryKey: ["admin-cardlock-sync-events"],
    queryFn: () => getAdminCardLockSyncEvents({ page_size: 20 }),
    enabled: queriesEnabled,
    staleTime: STALE_MS,
    retry: 2,
    refetchOnReconnect: true,
    refetchInterval: queriesEnabled ? POLL_MS : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const locks = locksData?.results ?? [];

  const showLocksError = locksIsError && locksError != null && !isCancelledError(locksError);

  const lockListErrorText =
    locksError == null
      ? ""
      : axios.isAxiosError(locksError) && locksError.response?.status === 401
        ? t("admin.door_locks.session_expired", { defaultValue: "Session expired. Sign in again." })
        : axios.isAxiosError(locksError) && locksError.response?.status === 403
          ? t("admin.door_locks.forbidden")
          : getErrorMessage(locksError);

  const onRefresh = useCallback(() => {
    void refetchStats();
    void refetchLocks();
    void refetchSync();
  }, [refetchStats, refetchLocks, refetchSync]);

  const syncEvents = syncData?.results ?? [];

  const navigateToRooms = useCallback(
    (opts?: { prefillRoom?: string; openAdd?: boolean }) => {
      const q = new URLSearchParams();
      if (opts?.prefillRoom) q.set("prefill_room", opts.prefillRoom);
      if (opts?.openAdd) q.set("open_add", "1");
      const qs = q.toString();
      router.push(`/(admin)/rooms${qs ? `?${qs}` : ""}` as any);
    },
    [router]
  );

  const syncSectionProps = {
    events: syncEvents,
    t,
    queriesEnabled,
    onNavigateRooms: navigateToRooms,
    syncIsError,
    syncError,
    syncFetching,
    onRetrySync: () => {
      void refetchSync();
    },
    verticalSyncCards: width < 440,
  };

  const listHeader = useMemo(
    () => (
      <View style={styles.listHeaderWrap}>
        <Text style={styles.sectionKicker}>
          {t("admin.door_locks.section_locks", { defaultValue: "Locks on your property" })}
        </Text>
        <RoomLinkBanner onNavigateRooms={() => navigateToRooms()} t={t} narrow={width < 480} />
        <SyncFeedSection {...syncSectionProps} />
      </View>
    ),
    [syncEvents, t, navigateToRooms, queriesEnabled, syncIsError, syncError, syncFetching, refetchSync, width]
  );

  const corridorHeader = useMemo(
    () => (
      <View style={styles.corridorHead}>
        <View style={styles.corridorHeadText}>
          <Text style={styles.sectionKicker}>
            {t("admin.door_locks.section_locks", { defaultValue: "Locks on your property" })}
          </Text>
          <Text style={styles.corridorSub}>
            {t("admin.door_locks.corridor_hint", {
              defaultValue: "Full-width corridor view · tap a door for access logs and details",
            })}
          </Text>
        </View>
        <View style={styles.corridorBadge}>
          <Text style={styles.corridorBadgeNum}>{locks.length}</Text>
          <Text style={styles.corridorBadgeLbl}>
            {t("admin.door_locks.locks_live", { defaultValue: "live" })}
          </Text>
        </View>
      </View>
    ),
    [locks.length, t]
  );

  const renderLock = useCallback(
    ({ item, index }: { item: AdminDoorLock; index: number }) => {
      const accent =
        item.status === "online" ? colors.success : item.status === "offline" ? colors.error : colors.warning;
      const bat = formatBatteryDisplay(item.battery_level, t);
      const lastAccess = item.last_accessed
        ? new Date(item.last_accessed).toLocaleString()
        : t("admin.door_locks.no_recent_access", { defaultValue: "No recent access" });
      const mdbBits = [item.room_status_mdb, item.mdb_card_status].filter(Boolean) as string[];

      const onOpen = () => router.push(`/(admin)/door-locks/${item.id}`);

      return (
        <FadeInViewDelayed delayMs={Math.min(index * 28, 240)}>
          <AnimatedCard onPress={onOpen} style={[styles.slabOuter, { borderColor: accent }]}>
            <View
              style={[
                styles.slabAccent,
                { backgroundColor: accent },
                isRTL
                  ? {
                      right: 0,
                      left: undefined,
                      borderTopLeftRadius: 0,
                      borderBottomLeftRadius: 0,
                      borderTopRightRadius: 20,
                      borderBottomRightRadius: 20,
                    }
                  : { left: 0, right: undefined },
              ]}
            />
            <View style={[styles.slabInner, slabWide ? styles.slabInnerWide : styles.slabInnerStack]}>
              <View style={[styles.slabPlaque, { borderColor: accent }, slabWide ? {} : styles.slabPlaqueStack]}>
                <Text style={styles.slabRoomNum}>{item.room_number ?? "—"}</Text>
                <Text style={styles.slabRoomHint}>{t("ui.room", { defaultValue: "Room" })}</Text>
              </View>

              <View style={styles.slabMain}>
                <View style={[styles.slabTopRow, isRTL && styles.rowReverse]}>
                  <View style={[styles.slabSerialBlock, isRTL && styles.rowReverse]}>
                    <MaterialCommunityIcons name="lock-smart" size={18} color="#475569" />
                    <Text style={styles.slabSerial} numberOfLines={1}>
                      {item.lock_serial_number}
                    </Text>
                  </View>
                  <StatusPill status={item.status} t={t} />
                </View>

                {mdbBits.length > 0 ? (
                  <View style={[styles.slabMdbRow, isRTL && styles.rowReverse]}>
                    {mdbBits.map((label) => (
                      <View key={label} style={styles.slabMdbChip}>
                        <Text style={styles.slabMdbChipText} numberOfLines={1}>
                          {label}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                <View style={[slabWide ? styles.slabMetricsWide : styles.slabMetricsStack]}>
                  <View style={[styles.metricCell, slabWide ? styles.metricCellWide : styles.metricCellStack]}>
                    <Text style={styles.metricLabel}>{t("admin.door_locks.guest_label", { defaultValue: "Guest" })}</Text>
                    <View style={[styles.metricValueRow, isRTL && styles.rowReverse]}>
                      <MaterialCommunityIcons name="account-heart-outline" size={16} color="#64748b" />
                      <Text style={styles.metricValueText} numberOfLines={2}>
                        {item.card_holder ?? "—"}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.metricCell, slabWide ? styles.metricCellWide : styles.metricCellStack]}>
                    <Text style={styles.metricLabel}>{t("admin.door_locks.card_label", { defaultValue: "Card" })}</Text>
                    <View style={[styles.metricValueRow, isRTL && styles.rowReverse]}>
                      <MaterialCommunityIcons name="credit-card-outline" size={16} color="#64748b" />
                      <Text style={styles.metricMono} numberOfLines={1}>
                        {item.card_id_masked ?? "—"}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.metricCell, slabWide ? styles.metricCellWide : styles.metricCellStack]}>
                    <Text style={styles.metricLabel}>{t("admin.door_locks.battery_label", { defaultValue: "Battery" })}</Text>
                    <View style={[styles.metricValueRow, isRTL && styles.rowReverse]}>
                      <MaterialCommunityIcons name={bat.icon} size={16} color="#64748b" />
                      <Text style={styles.metricValueText} numberOfLines={1}>
                        {bat.label}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={[styles.slabTimeRow, isRTL && styles.rowReverse]}>
                  <MaterialCommunityIcons name="clock-outline" size={16} color="#94a3b8" />
                  <Text style={styles.slabTimeText} numberOfLines={2}>
                    {lastAccess}
                  </Text>
                </View>
              </View>

              {slabWide ? (
                <View style={styles.slabChevron}>
                  <MaterialCommunityIcons name="chevron-right" size={22} color="#94a3b8" />
                </View>
              ) : null}
            </View>
          </AnimatedCard>
        </FadeInViewDelayed>
      );
    },
    [isRTL, router, slabWide, t]
  );

  const filters: { key: FilterKey; label: string }[] = [
    { key: "all", label: t("reservations.filter_all") },
    { key: "online", label: t("admin.door_locks.online") },
    { key: "offline", label: t("admin.door_locks.offline") },
    { key: "low_battery", label: t("admin.door_locks.low_battery") },
  ];

  if (!authHydrated) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#1e40af" />
      </View>
    );
  }

  if (!token) {
    return (
      <View style={styles.centered}>
        <MaterialCommunityIcons name="account-key-outline" size={40} color="#64748b" />
        <Text style={styles.errText}>{t("admin.door_locks.sign_in_hint", { defaultValue: "Sign in to load door locks and CardLock sync." })}</Text>
      </View>
    );
  }

  const lastUpdatedText =
    dataUpdatedAt > 0 ? t("admin.door_locks.last_updated", { time: formatShortTime(dataUpdatedAt) }) : "";

  const statItems = [
    { icon: "lock-outline" as const, value: statsLoading ? "—" : String(stats?.total_locks ?? 0), label: t("admin.door_locks.total"), color: "#93c5fd", delay: 0 },
    { icon: "wifi" as const, value: statsLoading ? "—" : String(stats?.online ?? 0), label: t("admin.door_locks.online"), color: "#86efac", delay: 55 },
    { icon: "wifi-off" as const, value: statsLoading ? "—" : String(stats?.offline ?? 0), label: t("admin.door_locks.offline"), color: "#fca5a5", delay: 110 },
    { icon: "battery-alert" as const, value: statsLoading ? "—" : String(stats?.low_battery ?? 0), label: t("admin.door_locks.low_battery"), color: "#fcd34d", delay: 165 },
    {
      icon: "cloud-sync-outline" as const,
      value: statsLoading ? "—" : String(stats?.sync_events_today ?? 0),
      label: t("admin.door_locks.sync_today", { defaultValue: "Sync today" }),
      color: "#c4b5fd",
      delay: 220,
    },
  ];

  const commandDeckEl = (
    <View style={[styles.commandDeck, showSplit && styles.commandDeckSidebar]}>
      <View style={[styles.commandDeckTop, isRTL && styles.rowReverse]}>
        <View style={styles.heroTitles}>
          <Text style={[styles.commandDeckEyebrow, showSplit && styles.commandDeckEyebrowSm]}>{t("admin.door_locks.deck_eyebrow", { defaultValue: "Operations" })}</Text>
          <Text style={[styles.heroTitle, showSplit && styles.heroTitleSm]}>{t("admin.door_locks.title")}</Text>
          {!showSplit ? (
            <Text style={styles.heroSub}>
              {t("admin.door_locks.subtitle", {
                defaultValue: "Monitor locks, battery, and CardLock sync.",
              })}
            </Text>
          ) : null}
          {lastUpdatedText ? <Text style={[styles.lastUpdatedLine, showSplit && styles.lastUpdatedSm]}>{lastUpdatedText}</Text> : null}
        </View>
        <Pressable
          onPress={onRefresh}
          disabled={isRefetching}
          style={({ pressed }) => [styles.heroRefresh, showSplit && styles.heroRefreshSm, pressed && styles.heroRefreshPressed]}
          accessibilityRole="button"
          accessibilityLabel={t("common.refresh")}
        >
          {isRefetching ? (
            <ActivityIndicator size="small" color="#e0e7ff" />
          ) : (
            <MaterialCommunityIcons name="refresh" size={showSplit ? 20 : 22} color="#e0e7ff" />
          )}
        </Pressable>
      </View>
      <View style={[styles.statPillStrip, (isWide || showSplit) && styles.statPillStripWide, compact && !showSplit && styles.statPillStripCompact, showSplit && styles.statPillStripSidebar]}>
        {statItems.map((s, index) => (
          <FadeInViewDelayed
            key={s.label}
            delayMs={s.delay}
            style={[
              styles.statPillWrap,
              showSplit && styles.statPillWrapSidebar,
              !showSplit && width < 560 && index === statItems.length - 1 && styles.statPillWrapLastRow,
            ]}
          >
            <View style={[styles.statPill, showSplit && styles.statPillSm]}>
              <MaterialCommunityIcons name={s.icon} size={showSplit ? 14 : 16} color={s.color} />
              <Text style={[styles.statPillValue, showSplit && styles.statPillValueSm]}>{s.value}</Text>
              <Text style={[styles.statPillLabel, showSplit && styles.statPillLabelSm]} numberOfLines={1}>
                {s.label}
              </Text>
            </View>
          </FadeInViewDelayed>
        ))}
      </View>
    </View>
  );

  const searchFiltersEl = (
    <>
      <SearchBar
        value={search}
        onChangeText={setSearch}
        placeholder={t("admin.door_locks.search_placeholder", { defaultValue: "Search room or serial…" })}
      />
      <View style={[styles.chipsRow, isRTL && styles.rowReverse]}>
        {filters.map((f) => (
          <Pressable
            key={f.key}
            onPress={() => setFilter(f.key)}
            style={({ pressed }) => [styles.chip, filter === f.key && styles.chipOn, pressed && styles.chipPressed]}
          >
            <Text style={[styles.chipText, filter === f.key && styles.chipTextOn]}>{f.label}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );

  const locksErrorEl = (
    <View style={[styles.centered, showSplit && styles.centeredMain]}>
      <MaterialCommunityIcons name="shield-alert-outline" size={40} color={colors.error} />
      <Text style={styles.errText}>{lockListErrorText}</Text>
    </View>
  );

  const locksLoadingEl = (
    <View style={[styles.centered, showSplit && styles.centeredMain]}>
      <ActivityIndicator size="large" color="#1e40af" />
    </View>
  );

  const emptyLocksBody = (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyIconCircle}>
        <MaterialCommunityIcons name="shield-lock-outline" size={36} color="#94a3b8" />
      </View>
      <Text style={styles.empty}>
        {(stats?.total_locks ?? 0) === 0 && !search.trim()
          ? t("admin.door_locks.empty_no_locks", {
              defaultValue:
                "No door locks yet. Add rooms in Stayline, then run website_sync so RoomNo matches each room number, or create locks in Django admin.",
            })
          : t("admin.door_locks.empty", { defaultValue: "No locks match your filters." })}
      </Text>
    </View>
  );

  /** Wide split layout: virtualized list beside sidebar. */
  const locksListSplitEl = (
    <FlatList
      data={locks}
      keyExtractor={(item) => String(item.id)}
      renderItem={renderLock}
      ListHeaderComponent={corridorHeader}
      contentContainerStyle={styles.listContentSplit}
      style={styles.flatListSplit}
      keyboardShouldPersistTaps="handled"
      removeClippedSubviews={Platform.OS !== "web"}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={onRefresh} tintColor="#1e40af" />}
      ListEmptyComponent={emptyLocksBody}
    />
  );

  /**
   * Narrow / mobile: one vertical ScrollView for hero, search, sync feed, and lock rows so the whole page scrolls
   * (hero was previously outside the scroll region, which felt “stuck” on short viewports / web).
   */
  const locksScrollMobileEl = (
    <ScrollView
      style={[styles.locksFlatListMobile, Platform.OS === "web" && styles.locksScrollWeb]}
      contentContainerStyle={styles.listContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator
      nestedScrollEnabled
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={onRefresh} tintColor="#1e40af" />}
    >
      {commandDeckEl}
      {searchFiltersEl}
      {showLocksError ? (
        <View style={styles.locksErrorInMainScroll}>
          <MaterialCommunityIcons name="shield-alert-outline" size={40} color={colors.error} />
          <Text style={styles.errText}>{lockListErrorText}</Text>
        </View>
      ) : (
        <>
          {listHeader}
          {locksLoading && !locks.length ? (
            <View style={styles.scrollLoading}>
              <ActivityIndicator size="large" color="#1e40af" />
            </View>
          ) : null}
          {!locksLoading && locks.length === 0 ? emptyLocksBody : null}
          {locks.map((item, index) => (
            <View key={String(item.id)} collapsable={false}>
              {renderLock({ item, index })}
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );

  return (
    <View
      style={[
        styles.screen,
        { paddingHorizontal: padX },
        showSplit && styles.screenSplitRoot,
        !showSplit && isWide && styles.screenWide,
      ]}
    >
      {showSplit ? (
        <View style={styles.splitRow}>
          <ScrollView
            style={styles.splitSidebar}
            contentContainerStyle={styles.splitSidebarContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {commandDeckEl}
            {searchFiltersEl}
            <RoomLinkBanner onNavigateRooms={() => navigateToRooms()} t={t} narrow={width < 480} />
            <SyncFeedSection {...syncSectionProps} />
          </ScrollView>
          <View style={styles.splitMain}>
            {showLocksError ? locksErrorEl : locksLoading && !locks.length ? locksLoadingEl : locksListSplitEl}
          </View>
        </View>
      ) : (
        <View style={styles.mainStack}>{locksScrollMobileEl}</View>
      )}
    </View>
  );
}

function StatusPill({
  status,
  t,
}: {
  status: AdminDoorLock["status"];
  t: TFunction;
}) {
  const cfg =
    status === "online"
      ? { bg: "#d1fae5", fg: "#065f46", label: t("admin.door_locks.online") }
      : status === "offline"
        ? { bg: "#fee2e2", fg: "#991b1b", label: t("admin.door_locks.offline") }
        : { bg: "#fef3c7", fg: "#92400e", label: t("admin.door_locks.status_error", { defaultValue: "Error" }) };
  return (
    <View style={[styles.pill, { backgroundColor: cfg.bg }]}>
      <Text style={[styles.pillText, { color: cfg.fg }]}>{cfg.label}</Text>
    </View>
  );
}

function RoomLinkBanner({
  onNavigateRooms,
  t,
  narrow,
}: {
  onNavigateRooms: () => void;
  t: TFunction;
  narrow?: boolean;
}) {
  const roomsBtn = (
    <Pressable
      onPress={onNavigateRooms}
      style={({ pressed }) => [
        styles.linkBannerBtn,
        narrow && styles.linkBannerBtnFull,
        pressed && { opacity: 0.9 },
      ]}
    >
      <MaterialCommunityIcons name="bed-king-outline" size={18} color="#fff" />
      <Text style={styles.linkBannerBtnText}>{t("admin.door_locks.open_rooms", { defaultValue: "Rooms" })}</Text>
    </Pressable>
  );

  const copy = (
    <>
      <View style={styles.linkBannerIconWrap}>
        <MaterialCommunityIcons name="link-variant" size={20} color="#4f46e5" />
      </View>
      <View style={styles.linkBannerTextCol}>
        <Text style={styles.linkBannerTitle}>
          {t("admin.door_locks.room_link_title", { defaultValue: "Linked to Stayline rooms" })}
        </Text>
        <Text style={styles.linkBannerSub}>
          {t("admin.door_locks.room_link_sub", {
            defaultValue:
              "CardLock RoomNo must match each room number. Open Rooms to align numbers, then run website_sync.",
          })}
        </Text>
      </View>
    </>
  );

  return (
    <FadeInViewDelayed delayMs={0}>
      <View style={[styles.linkBanner, narrow && styles.linkBannerStack]}>
        {narrow ? (
          <>
            <View style={styles.linkBannerTop}>{copy}</View>
            {roomsBtn}
          </>
        ) : (
          <>
            {copy}
            {roomsBtn}
          </>
        )}
      </View>
    </FadeInViewDelayed>
  );
}

function SyncFeedSection({
  events,
  t,
  onNavigateRooms,
  queriesEnabled,
  syncIsError,
  syncError,
  syncFetching,
  onRetrySync,
  verticalSyncCards,
}: {
  events: CardLockSyncEvent[];
  t: TFunction;
  onNavigateRooms: (opts?: { prefillRoom?: string; openAdd?: boolean }) => void;
  queriesEnabled: boolean;
  syncIsError: boolean;
  syncError: unknown;
  syncFetching: boolean;
  onRetrySync: () => void;
  verticalSyncCards?: boolean;
}) {
  const [selected, setSelected] = useState<CardLockSyncEvent | null>(null);
  const [feedExpanded, setFeedExpanded] = useState(false);

  const closeModal = useCallback(() => {
    setSelected(null);
  }, []);

  const goRooms = useCallback(
    (opts?: { prefillRoom?: string; openAdd?: boolean }) => {
      closeModal();
      InteractionManager.runAfterInteractions(() => onNavigateRooms(opts));
    },
    [closeModal, onNavigateRooms]
  );

  const selectedRoomNo = selected ? extractPrimaryRoomNo(selected.data as Record<string, unknown>) : null;

  const { data: roomsCheck, isFetching: roomCheckLoading, isError: roomCheckError } = useQuery({
    queryKey: ["admin-rooms-number-match", selectedRoomNo],
    queryFn: () => getAdminRooms({ search: selectedRoomNo ?? "", page_size: 100 }),
    enabled: !!selected && !!selectedRoomNo && queriesEnabled,
    staleTime: 30_000,
  });

  const roomExists = useMemo(() => {
    if (!selectedRoomNo || !roomsCheck?.results) return null as boolean | null;
    const want = normalizeRoomNoForMatch(selectedRoomNo);
    return roomsCheck.results.some((r: { room_number?: string }) =>
      normalizeRoomNoForMatch(String(r.room_number ?? "")) === want
    );
  }, [selectedRoomNo, roomsCheck]);

  const detailRows = useMemo(
    () =>
      selected
        ? buildCardLockDetailRows(selected.source_table, selected.data as Record<string, unknown>, {
            skipEmpty: true,
          })
        : [],
    [selected]
  );

  const tone = selected ? eventVisualTone(selected.event_type) : null;
  const tblIcon = selected ? tableIcon(selected.source_table) : "database-outline";
  const { height: windowHeight } = useWindowDimensions();
  const modalMaxHeight = Math.max(320, Math.min(windowHeight * 0.9, windowHeight - 24));

  return (
    <View style={styles.syncSection}>
      <View style={styles.syncHeaderRow}>
        <View style={styles.syncTitleBadge}>
          <MaterialCommunityIcons name="cloud-sync" size={16} color="#5b21b6" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.syncTitle}>
            {t("admin.door_locks.sync_feed_title", { defaultValue: "CardLock sync (recent)" })}
          </Text>
          <Text style={styles.syncSubtitle}>
            {t("admin.door_locks.sync_subtitle", { defaultValue: "Live feed · tap a card for a readable summary" })}
          </Text>
        </View>
        {events.length > 0 ? (
          <Pressable
            onPress={() => setFeedExpanded((e) => !e)}
            style={({ pressed }) => [styles.syncExpandBtn, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={feedExpanded ? t("common.collapse", { defaultValue: "Collapse" }) : t("common.expand", { defaultValue: "Expand" })}
          >
            <MaterialCommunityIcons name={feedExpanded ? "chevron-up" : "chevron-down"} size={22} color="#5b21b6" />
          </Pressable>
        ) : null}
      </View>
      {syncIsError && syncError != null && !isCancelledError(syncError) ? (
        <View style={styles.syncErrorBox}>
          <MaterialCommunityIcons name="cloud-off-outline" size={22} color={colors.error} />
          <View style={styles.syncErrorTextCol}>
            <Text style={styles.syncErrorTitle}>
              {t("admin.door_locks.sync_feed_error", { defaultValue: "Could not load sync feed." })}
            </Text>
            <Text style={styles.syncErrorDetail} numberOfLines={3}>
              {getErrorMessage(syncError)}
            </Text>
            <Pressable
              onPress={onRetrySync}
              disabled={syncFetching}
              style={({ pressed }) => [styles.syncRetryBtn, pressed && { opacity: 0.88 }]}
            >
              {syncFetching ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text style={styles.syncRetryBtnText}>
                  {t("admin.door_locks.sync_retry", { defaultValue: "Retry" })}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : events.length === 0 ? (
        <Text style={styles.syncEmpty}>
          {t("admin.door_locks.sync_empty", {
            defaultValue: "No sync events yet. Set website_sync api.events_endpoint to /api/integrations/cardlock/events/ and CARDLOCK_INGEST_SECRET in .env.",
          })}
        </Text>
      ) : !feedExpanded ? (
        <Pressable
          onPress={() => setFeedExpanded(true)}
          style={({ pressed }) => [styles.syncCollapsedHint, pressed && { opacity: 0.9 }]}
        >
          <MaterialCommunityIcons name="gesture-tap" size={18} color="#7c3aed" />
          <Text style={styles.syncCollapsedHintText}>
            {t("admin.door_locks.sync_collapsed_hint", {
              count: events.length,
              defaultValue: "{{count}} recent events — tap to open the live strip",
            })}
          </Text>
          <MaterialCommunityIcons name="chevron-right" size={20} color="#7c3aed" />
        </Pressable>
      ) : verticalSyncCards ? (
        <View style={styles.syncVerticalList}>
          {events.map((ev, i) => {
            const evTone = eventVisualTone(ev.event_type);
            const preview = summarizePayloadPreview(ev.data as Record<string, unknown>);
            const evIcon = tableIcon(ev.source_table);
            return (
              <FadeInViewDelayed key={ev.id} delayMs={Math.min(i * 50, 300)}>
                <AnimatedCard onPress={() => setSelected(ev)} style={styles.syncCardWrapVertical}>
                  <View style={styles.syncCardVertical}>
                    <View style={[styles.syncCardAccent, { backgroundColor: evTone.fg }]} />
                    <View style={styles.syncCardHeadBlock}>
                      <View style={styles.syncCardHeaderRow}>
                        <MaterialCommunityIcons name={evIcon as any} size={20} color="#1e3a8a" />
                        <Text style={styles.syncTable} numberOfLines={3}>
                          {ev.source_table}
                        </Text>
                      </View>
                      <View style={[styles.syncTypeChipInline, { backgroundColor: evTone.bg }]}>
                        <Text style={[styles.syncTypeChipText, { color: evTone.fg }]} numberOfLines={2}>
                          {evTone.label}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.syncMeta} numberOfLines={3}>
                      {humanizeEventType(ev.event_type)} · #{ev.source_key}
                    </Text>
                    {preview ? (
                      <Text style={styles.syncPreview} numberOfLines={4}>
                        {preview}
                      </Text>
                    ) : null}
                    <View style={styles.syncCardFooter}>
                      <Text style={styles.syncOpenHint}>
                        {t("admin.door_locks.open_details", { defaultValue: "Details" })}
                      </Text>
                      <MaterialCommunityIcons name="chevron-right" size={18} color="#7c3aed" />
                    </View>
                    <Text style={styles.syncTime}>{new Date(ev.created_at).toLocaleString()}</Text>
                  </View>
                </AnimatedCard>
              </FadeInViewDelayed>
            );
          })}
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.syncScroll}>
          {events.map((ev, i) => {
            const evTone = eventVisualTone(ev.event_type);
            const preview = summarizePayloadPreview(ev.data as Record<string, unknown>);
            const evIcon = tableIcon(ev.source_table);
            return (
              <FadeInViewDelayed key={ev.id} delayMs={Math.min(i * 50, 300)}>
                <AnimatedCard onPress={() => setSelected(ev)} style={styles.syncCardWrap}>
                  <View style={styles.syncCard}>
                    <View style={[styles.syncCardAccent, { backgroundColor: evTone.fg }]} />
                    <View style={styles.syncCardHeadBlock}>
                      <View style={styles.syncCardHeaderRow}>
                        <MaterialCommunityIcons name={evIcon as any} size={20} color="#1e3a8a" />
                        <Text style={styles.syncTable} numberOfLines={2}>
                          {ev.source_table}
                        </Text>
                      </View>
                      <View style={[styles.syncTypeChipInline, { backgroundColor: evTone.bg }]}>
                        <Text style={[styles.syncTypeChipText, { color: evTone.fg }]} numberOfLines={1}>
                          {evTone.label}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.syncMeta} numberOfLines={2}>
                      {humanizeEventType(ev.event_type)} · #{ev.source_key}
                    </Text>
                    {preview ? (
                      <Text style={styles.syncPreview} numberOfLines={2}>
                        {preview}
                      </Text>
                    ) : null}
                    <View style={styles.syncCardFooter}>
                      <Text style={styles.syncOpenHint}>
                        {t("admin.door_locks.open_details", { defaultValue: "Details" })}
                      </Text>
                      <MaterialCommunityIcons name="chevron-right" size={18} color="#7c3aed" />
                    </View>
                    <Text style={styles.syncTime}>{new Date(ev.created_at).toLocaleString()}</Text>
                  </View>
                </AnimatedCard>
              </FadeInViewDelayed>
            );
          })}
        </ScrollView>
      )}

      <Modal
        visible={!!selected}
        transparent
        animationType={Platform.OS === "web" ? "fade" : "slide"}
        onRequestClose={closeModal}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeModal} accessibilityRole="button" />
          <View style={[styles.modalCard, { maxHeight: modalMaxHeight }]}>
            {selected && tone ? (
              <ScrollView
                style={[styles.modalScroll, { maxHeight: modalMaxHeight }]}
                contentContainerStyle={styles.modalScrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator
                bounces={false}
              >
                <View style={styles.modalHero}>
                  <View style={styles.modalHeroIcon}>
                    <MaterialCommunityIcons name={tblIcon as any} size={28} color="#fff" />
                  </View>
                  <View style={styles.modalHeroText}>
                    <Text style={styles.modalEyebrow}>{t("admin.door_locks.sync_event", { defaultValue: "Sync event" })}</Text>
                    <Text style={styles.modalHeroTitle}>{selected.source_table}</Text>
                    <View style={[styles.modalChip, { backgroundColor: tone.bg }]}>
                      <Text style={[styles.modalChipText, { color: tone.fg }]} numberOfLines={3}>
                        {tone.label} · {humanizeEventType(selected.event_type)}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.modalBodyPad}>
                  <View style={styles.modalMetaBar}>
                    <MaterialCommunityIcons name="identifier" size={16} color="#64748b" />
                    <Text style={styles.modalMetaText}>
                      {t("admin.door_locks.source_key_label", { defaultValue: "Source key" })}: {selected.source_key}
                    </Text>
                  </View>
                  <View style={styles.modalTimeRow}>
                    <MaterialCommunityIcons name="clock-outline" size={14} color="#94a3b8" />
                    <Text style={styles.modalTime}>{new Date(selected.created_at).toLocaleString()}</Text>
                  </View>

                  {selectedRoomNo ? (
                    <View style={styles.modalRoomPanel}>
                    <Text style={styles.modalRoomPanelTitle}>
                      {t("admin.door_locks.room_panel_title", { defaultValue: "Stayline link" })}
                    </Text>
                    <Text style={styles.modalRoomNumberBig}>{selectedRoomNo}</Text>
                    {roomCheckLoading ? (
                      <View style={styles.modalRoomLoading}>
                        <ActivityIndicator size="small" color="#4f46e5" />
                        <Text style={styles.modalRoomLoadingText}>
                          {t("admin.door_locks.checking_room", { defaultValue: "Checking your room list…" })}
                        </Text>
                      </View>
                    ) : roomCheckError ? (
                      <View style={styles.modalStatusWarn}>
                        <MaterialCommunityIcons name="cloud-off-outline" size={22} color="#c2410c" />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.modalStatusTitleWarn}>
                            {t("admin.door_locks.room_check_failed_title", { defaultValue: "Could not verify" })}
                          </Text>
                          <Text style={styles.modalStatusBodyWarn}>
                            {t("admin.door_locks.room_check_failed_body", {
                              defaultValue: "Try Rooms to search or add this number manually.",
                            })}
                          </Text>
                          <Pressable onPress={() => goRooms({ prefillRoom: selectedRoomNo, openAdd: true })} style={({ pressed }) => [styles.modalLinkBtn, pressed && { opacity: 0.88 }]}>
                            <MaterialCommunityIcons name="plus-circle-outline" size={18} color="#fff" />
                            <Text style={styles.modalLinkBtnText}>
                              {t("admin.door_locks.add_room_cta", { defaultValue: "Add room with this number" })}
                            </Text>
                          </Pressable>
                          <Pressable onPress={() => goRooms({ prefillRoom: selectedRoomNo })} style={({ pressed }) => [styles.modalTextLink, pressed && { opacity: 0.7 }]}>
                            <Text style={styles.modalTextLinkLabel}>
                              {t("admin.door_locks.find_in_rooms", { defaultValue: "Find in Rooms" })}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : roomExists === true ? (
                      <View style={styles.modalStatusOk}>
                        <MaterialCommunityIcons name="check-decagram" size={22} color="#059669" />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.modalStatusTitle}>
                            {t("admin.door_locks.room_exists_title", { defaultValue: "Room found" })}
                          </Text>
                          <Text style={styles.modalStatusBody}>
                            {t("admin.door_locks.room_exists_body", {
                              defaultValue:
                                "This number matches a room in Stayline. After website_sync, locks stay aligned with that room.",
                            })}
                          </Text>
                          <Pressable
                            onPress={() => goRooms({ prefillRoom: selectedRoomNo })}
                            style={({ pressed }) => [styles.modalLinkBtn, styles.modalLinkBtnSecondary, pressed && { opacity: 0.88 }]}
                          >
                            <MaterialCommunityIcons name="magnify" size={18} color="#1d4ed8" />
                            <Text style={styles.modalLinkBtnTextSecondary}>
                              {t("admin.door_locks.find_in_rooms", { defaultValue: "Find in Rooms" })}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <View style={styles.modalStatusWarn}>
                        <MaterialCommunityIcons name="alert-decagram-outline" size={22} color="#c2410c" />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.modalStatusTitleWarn}>
                            {t("admin.door_locks.room_missing_title", { defaultValue: "No matching room yet" })}
                          </Text>
                          <Text style={styles.modalStatusBodyWarn}>
                            {t("admin.door_locks.room_missing_body", {
                              defaultValue:
                                "Add a room using this exact number (including dashes), save, then run website_sync so CardLock can attach the lock.",
                            })}
                          </Text>
                          <Pressable onPress={() => goRooms({ prefillRoom: selectedRoomNo, openAdd: true })} style={({ pressed }) => [styles.modalLinkBtn, pressed && { opacity: 0.88 }]}>
                            <MaterialCommunityIcons name="plus-circle-outline" size={18} color="#fff" />
                            <Text style={styles.modalLinkBtnText}>
                              {t("admin.door_locks.add_room_cta", { defaultValue: "Add room with this number" })}
                            </Text>
                          </Pressable>
                          <Pressable onPress={() => goRooms()} style={({ pressed }) => [styles.modalTextLink, pressed && { opacity: 0.7 }]}>
                            <Text style={styles.modalTextLinkLabel}>
                              {t("admin.door_locks.browse_rooms", { defaultValue: "Open Rooms list" })}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    )}
                    </View>
                  ) : selected.source_table.toLowerCase().includes("room") ? (
                    <Text style={styles.modalSoftHint}>
                      {t("admin.door_locks.modal_room_generic", {
                        defaultValue: "RoomInfo events create or update locks when RoomNo matches a room number.",
                      })}
                    </Text>
                  ) : null}

                  <Text style={styles.modalSectionIntro}>
                    {t("admin.door_locks.payload_intro", {
                      defaultValue: "Everything below comes from CardLock in plain language — nothing to decode.",
                    })}
                  </Text>
                  <Text style={styles.modalSectionLabel}>
                    {t("admin.door_locks.payload_section", { defaultValue: "Record details" })}
                  </Text>
                  {detailRows.map((row, ri) => (
                    <View key={`${row.key}-${ri}`} style={styles.detailRow}>
                      <View style={styles.detailIconWrap}>
                        <MaterialCommunityIcons name={row.icon as any} size={18} color="#475569" />
                      </View>
                      <View style={styles.detailTextCol}>
                        <Text style={styles.detailLabel}>{row.label}</Text>
                        <Text style={styles.detailValue} selectable>
                          {row.value}
                        </Text>
                      </View>
                    </View>
                  ))}

                  <Pressable style={styles.modalClose} onPress={closeModal}>
                    <Text style={styles.modalCloseText}>{t("common.close", { defaultValue: "Close" })}</Text>
                  </Pressable>
                </View>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    width: "100%",
    alignSelf: "stretch",
    minHeight: 0,
    paddingTop: spacing[2],
    backgroundColor: "#e8edf5",
    ...Platform.select({ web: { minHeight: "100%" as unknown as number, maxWidth: "100%" as unknown as number } }),
  },
  /** Non-split: hero + filters shrink; FlatList fills rest and scrolls lock cards (avoids clipped rows). */
  mainStack: {
    flex: 1,
    minHeight: 0,
    width: "100%",
    alignSelf: "stretch",
  },
  locksPanel: {
    flex: 1,
    minHeight: 0,
    width: "100%",
  },
  locksFlatListMobile: {
    flex: 1,
    minHeight: 0,
    width: "100%",
    ...Platform.select({ web: { minHeight: 0 } }),
  },
  /** Web: ensure the scroll view participates in flex layout so inner content can scroll. */
  locksScrollWeb: {
    ...Platform.select({
      web: {
        flex: 1,
        alignSelf: "stretch",
        height: "100%" as unknown as number,
      },
      default: {},
    }),
  },
  scrollLoading: {
    paddingVertical: spacing[6],
    alignItems: "center",
    justifyContent: "center",
  },
  screenWide: {
    paddingHorizontal: spacing[6],
    ...Platform.select({ web: { paddingHorizontal: 40 } }),
  },
  screenSplitRoot: {
    paddingHorizontal: 0,
    paddingTop: 0,
    backgroundColor: "#e2e8f0",
    ...Platform.select({ web: { height: "100%" as unknown as number } }),
  },
  splitRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "stretch",
    width: "100%",
    minHeight: 0,
  },
  splitSidebar: {
    width: 318,
    flexGrow: 0,
    flexShrink: 0,
    alignSelf: "stretch",
    backgroundColor: "#eef2f7",
    borderRightWidth: 1,
    borderRightColor: "#cbd5e1",
    ...Platform.select({ web: { height: "100%" as unknown as number } }),
  },
  splitSidebarContent: {
    paddingHorizontal: spacing[3],
    paddingTop: spacing[3],
    paddingBottom: spacing[10],
    gap: spacing[2],
  },
  splitMain: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    backgroundColor: "#e8edf5",
    ...Platform.select({ web: { overflow: "hidden" as const } }),
  },
  flatListSplit: { flex: 1, width: "100%" },
  listContentSplit: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    paddingBottom: spacing[10],
    gap: spacing[3],
    ...Platform.select({ web: { maxWidth: "100%" as unknown as number } }),
  },
  centeredMain: { flex: 1, minHeight: 280 },
  corridorHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing[3],
    marginBottom: spacing[2],
    paddingBottom: spacing[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#cbd5e1",
  },
  corridorHeadText: { flex: 1, minWidth: 0 },
  corridorSub: {
    fontSize: 12,
    color: "#64748b",
    fontWeight: "600",
    marginTop: 4,
    lineHeight: 17,
  },
  corridorBadge: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: "#0f172a",
    minWidth: 56,
  },
  corridorBadgeNum: { fontSize: 20, fontWeight: "900", color: "#f8fafc" },
  corridorBadgeLbl: { fontSize: 9, fontWeight: "800", color: "#94a3b8", textTransform: "uppercase", marginTop: 2 },
  commandDeckSidebar: {
    marginBottom: 0,
    padding: spacing[3],
    borderRadius: radius.lg,
  },
  commandDeckEyebrowSm: { fontSize: 10, marginBottom: 2 },
  heroTitleSm: { fontSize: 18 },
  lastUpdatedSm: { marginTop: 4, fontSize: 10 },
  heroRefreshSm: { width: 38, height: 38 },
  statPillStripSidebar: {
    marginTop: spacing[3],
    gap: spacing[1],
    justifyContent: "space-between",
  },
  statPillWrapSidebar: {
    flexBasis: "31%",
    minWidth: 72,
    maxWidth: "33%" as unknown as number,
    flexGrow: 1,
  },
  statPillSm: { paddingVertical: 6, paddingHorizontal: 4, gap: 2 },
  statPillValueSm: { fontSize: 14 },
  statPillLabelSm: { fontSize: 8 },
  commandDeck: {
    marginBottom: spacing[4],
    borderRadius: radius.xl,
    padding: spacing[4],
    backgroundColor: "#0f172a",
    borderWidth: 1,
    borderColor: "#1e293b",
    ...shadows.md,
  },
  commandDeckTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing[3] },
  commandDeckEyebrow: {
    fontSize: 11,
    fontWeight: "800",
    color: "#94a3b8",
    textTransform: "uppercase",
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  heroTitles: { flex: 1, minWidth: 0 },
  heroTitle: { fontSize: 24, fontWeight: "800", color: "#f8fafc", letterSpacing: -0.5 },
  heroSub: { ...typography.sm, color: "#cbd5e1", marginTop: spacing[1], fontWeight: "600" },
  heroRefresh: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroRefreshPressed: { opacity: 0.92 },
  lastUpdatedLine: { ...typography.xs, color: "#94a3b8", marginTop: spacing[2], fontWeight: "600" },
  statPillStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
    marginTop: spacing[4],
    justifyContent: "space-between",
  },
  statPillStripWide: {
    justifyContent: "flex-start",
    gap: spacing[3],
  },
  statPillStripCompact: {
    justifyContent: "space-between",
  },
  statPillWrap: {
    flexGrow: 1,
    flexBasis: "30%",
    minWidth: 96,
    maxWidth: "48%" as unknown as number,
  },
  /** Fifth stat (“Sync today”) spans full width on narrow 2-column grids. */
  statPillWrapLastRow: {
    width: "100%",
    maxWidth: "100%",
    flexBasis: "100%",
    flexGrow: 1,
  },
  statPill: {
    borderRadius: radius.lg,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[2],
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    gap: 4,
  },
  statPillValue: { fontSize: 17, fontWeight: "800", color: "#f1f5f9" },
  statPillLabel: { fontSize: 9, fontWeight: "700", color: "#94a3b8", textAlign: "center" },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2], marginBottom: spacing[3] },
  chip: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.full,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipPressed: { opacity: 0.88 },
  chipText: { fontSize: 12, fontWeight: "600", color: colors.gray700 },
  chipTextOn: { color: colors.white },
  listHeaderWrap: { marginBottom: spacing[2] },
  sectionKicker: {
    fontSize: 12,
    fontWeight: "800",
    color: "#475569",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginBottom: spacing[3],
  },
  listContent: {
    paddingBottom: spacing[10],
    gap: spacing[3],
    width: "100%",
    maxWidth: "100%",
  },
  locksErrorInMainScroll: {
    paddingVertical: spacing[8],
    alignItems: "center",
    width: "100%",
  },
  slabOuter: {
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 0,
    overflow: "hidden",
    marginBottom: spacing[2],
    maxWidth: "100%",
    alignSelf: "stretch",
    ...shadows.md,
  },
  slabAccent: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 6,
    zIndex: 0,
    borderTopLeftRadius: 20,
    borderBottomLeftRadius: 20,
  },
  slabInner: {
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[3],
    gap: spacing[2],
    zIndex: 1,
  },
  slabInnerWide: {
    flexDirection: "row",
    alignItems: "stretch",
    paddingLeft: spacing[4],
  },
  slabInnerStack: {
    flexDirection: "column",
    alignItems: "stretch",
    paddingLeft: spacing[4],
  },
  slabPlaque: {
    minWidth: 88,
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[2],
    borderRadius: 16,
    borderWidth: 2,
    backgroundColor: "#f8fafc",
    alignItems: "center",
    justifyContent: "center",
  },
  slabPlaqueStack: {
    alignSelf: "center",
    minWidth: 120,
    marginBottom: spacing[2],
  },
  slabRoomNum: { fontSize: 28, fontWeight: "900", color: "#0f172a", letterSpacing: -1.2 },
  slabRoomHint: { fontSize: 10, fontWeight: "800", color: "#64748b", marginTop: 4, textTransform: "uppercase" },
  slabMain: { flex: 1, minWidth: 0, gap: spacing[2] },
  slabTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
  },
  slabSerialBlock: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 },
  slabSerial: { flex: 1, fontSize: 13, fontWeight: "700", color: "#334155" },
  slabMdbRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 2 },
  slabMdbChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    maxWidth: "100%",
  },
  slabMdbChipText: { fontSize: 11, fontWeight: "800", color: "#475569" },
  slabMetricsWide: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
    marginTop: spacing[1],
  },
  slabMetricsStack: {
    flexDirection: "column",
    gap: spacing[2],
    marginTop: spacing[1],
  },
  metricCell: {
    padding: spacing[2],
    borderRadius: 12,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  metricCellWide: {
    flexGrow: 1,
    flexBasis: "30%",
    minWidth: 100,
  },
  metricCellStack: {
    alignSelf: "stretch",
    width: "100%",
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#94a3b8",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  metricValueRow: { flexDirection: "row", alignItems: "flex-start", gap: 6, minHeight: 22 },
  metricValueText: { flex: 1, fontSize: 13, fontWeight: "700", color: "#1e293b", lineHeight: 18 },
  metricMono: { flex: 1, fontSize: 13, fontWeight: "700", color: "#475569" },
  slabTimeRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: spacing[1], paddingTop: spacing[2], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#e2e8f0" },
  slabTimeText: { flex: 1, fontSize: 12, fontWeight: "600", color: "#64748b", lineHeight: 18 },
  slabChevron: { justifyContent: "center", alignItems: "center", alignSelf: "center", paddingLeft: 4 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: "700" },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%" },
  metaText: { fontSize: 12, color: colors.gray600, fontWeight: "600" },
  rowReverse: { flexDirection: "row-reverse" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  errText: { ...adminStyles.statLabel, textAlign: "center", marginTop: 12, color: colors.gray600 },
  emptyWrap: { alignItems: "center", paddingVertical: 32, paddingHorizontal: 12 },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  empty: { textAlign: "center", color: "#64748b", fontSize: 14, lineHeight: 21, maxWidth: 320 },
  linkBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#eef2ff",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#c7d2fe",
    maxWidth: "100%",
  },
  linkBannerStack: {
    flexDirection: "column",
    alignItems: "stretch",
  },
  linkBannerTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    width: "100%",
  },
  linkBannerIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#e0e7ff",
  },
  linkBannerTextCol: { flex: 1, minWidth: 0 },
  linkBannerTitle: { fontSize: 14, fontWeight: "800", color: "#312e81" },
  linkBannerSub: { fontSize: 12, color: "#4338ca", marginTop: 4, lineHeight: 17 },
  linkBannerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#4f46e5",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  linkBannerBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  linkBannerBtnFull: {
    alignSelf: "stretch",
    justifyContent: "center",
  },
  syncSection: { marginBottom: 18 },
  syncHeaderRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  syncExpandBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#f5f3ff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#ddd6fe",
  },
  syncCollapsedHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "#faf5ff",
    borderWidth: 1,
    borderColor: "#e9d5ff",
  },
  syncCollapsedHintText: { flex: 1, fontSize: 13, color: "#5b21b6", fontWeight: "700", lineHeight: 18 },
  syncTitleBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#ede9fe",
    alignItems: "center",
    justifyContent: "center",
  },
  syncTitle: { fontSize: 16, fontWeight: "800", color: "#1e293b", letterSpacing: -0.3 },
  syncSubtitle: { fontSize: 11, color: "#64748b", marginTop: 3, fontWeight: "600" },
  syncEmpty: { fontSize: 12, color: colors.gray600, lineHeight: 18, paddingVertical: 4 },
  syncErrorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing[3],
    padding: spacing[4],
    borderRadius: radius.lg,
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
  },
  syncErrorTextCol: { flex: 1, minWidth: 0 },
  syncErrorTitle: { fontSize: 14, fontWeight: "800", color: colors.gray900 },
  syncErrorDetail: { fontSize: 12, color: colors.gray600, marginTop: spacing[1], lineHeight: 18 },
  syncRetryBtn: {
    alignSelf: "flex-start",
    marginTop: spacing[3],
    backgroundColor: colors.primary,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: radius.md,
    minWidth: 100,
    alignItems: "center",
    justifyContent: "center",
  },
  syncRetryBtnText: { color: colors.white, fontWeight: "800", fontSize: 13 },
  syncScroll: { gap: 12, paddingBottom: 8, paddingRight: 4 },
  /** Stacked sync cards: no nested ScrollView — parent FlatList scrolls everything. */
  syncVerticalList: { gap: 12, width: "100%", paddingBottom: 4 },
  syncCardWrapVertical: {
    width: "100%",
    maxWidth: "100%",
    alignSelf: "stretch",
    borderRadius: 16,
    ...Platform.select({
      ios: {
        shadowColor: "#312e81",
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 10,
      },
      android: { elevation: 4 },
      default: {},
    }),
  },
  syncCardVertical: {
    width: "100%",
    minWidth: 0,
    minHeight: 148,
    padding: 12,
    paddingTop: 11,
    borderRadius: 16,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    overflow: "hidden",
  },
  syncCardWrap: {
    width: 200,
    borderRadius: 16,
    ...Platform.select({
      ios: {
        shadowColor: "#312e81",
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 10,
      },
      android: { elevation: 4 },
      default: {},
    }),
  },
  syncCard: {
    width: 200,
    minHeight: 148,
    padding: 12,
    paddingTop: 11,
    borderRadius: 16,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    overflow: "hidden",
  },
  syncCardAccent: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
  },
  syncCardHeadBlock: {
    marginLeft: 6,
    gap: 8,
  },
  syncCardHeaderRow: { flexDirection: "row", alignItems: "flex-start", gap: 6, width: "100%" },
  syncTypeChipInline: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, maxWidth: "100%" },
  syncTypeChipText: { fontSize: 10, fontWeight: "800" },
  syncTable: { fontSize: 13, fontWeight: "800", color: "#1e3a8a", flex: 1, flexShrink: 1, minWidth: 0 },
  syncMeta: { fontSize: 11, color: "#64748b", marginTop: 8, marginLeft: 6, lineHeight: 15, fontWeight: "600" },
  syncPreview: {
    fontSize: 12,
    color: "#334155",
    marginTop: 8,
    marginLeft: 6,
    lineHeight: 16,
    fontWeight: "600",
  },
  syncCardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    marginLeft: 6,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#e2e8f0",
  },
  syncOpenHint: { fontSize: 12, fontWeight: "800", color: "#7c3aed" },
  syncTime: { fontSize: 10, color: "#94a3b8", marginTop: 6, fontWeight: "600", marginLeft: 6 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.55)",
    justifyContent: "flex-end",
    paddingHorizontal: 10,
    paddingBottom: Platform.OS === "ios" ? 8 : 10,
  },
  modalCard: {
    backgroundColor: "#f8fafc",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 0,
    paddingBottom: 0,
    overflow: "hidden",
    marginBottom: 4,
    width: "100%",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.12,
        shadowRadius: 16,
      },
      android: { elevation: 16 },
      default: {},
    }),
  },
  modalScroll: {
    width: "100%",
  },
  modalScrollContent: {
    paddingBottom: 24,
  },
  modalBodyPad: {
    paddingHorizontal: 18,
    paddingTop: 4,
  },
  modalHero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#312e81",
    paddingHorizontal: 18,
    paddingVertical: 20,
    marginBottom: 12,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },
  modalHeroIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalHeroText: { flex: 1, minWidth: 0 },
  modalEyebrow: { fontSize: 11, fontWeight: "700", color: "rgba(255,255,255,0.75)", textTransform: "uppercase", letterSpacing: 0.6 },
  modalHeroTitle: { fontSize: 22, fontWeight: "800", color: "#fff", marginTop: 4, letterSpacing: -0.5 },
  modalChip: { alignSelf: "flex-start", marginTop: 8, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  modalChipText: { fontSize: 11, fontWeight: "800" },
  modalMetaBar: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  modalMetaText: { fontSize: 12, color: "#475569", fontWeight: "600", flex: 1 },
  modalTimeRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 },
  modalTime: { fontSize: 12, color: "#64748b", fontWeight: "600" },
  modalRoomPanel: {
    marginBottom: 14,
    padding: 14,
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  modalRoomPanelTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  modalRoomNumberBig: { fontSize: 26, fontWeight: "800", color: "#0f172a", letterSpacing: -0.5, marginBottom: 10 },
  modalRoomLoading: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  modalRoomLoadingText: { fontSize: 13, color: "#64748b", fontWeight: "600" },
  modalStatusOk: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
    padding: 12,
    backgroundColor: "#ecfdf5",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#a7f3d0",
  },
  modalStatusWarn: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
    padding: 12,
    backgroundColor: "#fff7ed",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#fed7aa",
  },
  modalStatusTitle: { fontSize: 15, fontWeight: "800", color: "#065f46" },
  modalStatusBody: { fontSize: 13, color: "#047857", lineHeight: 19, marginTop: 4, fontWeight: "600" },
  modalStatusTitleWarn: { fontSize: 15, fontWeight: "800", color: "#9a3412" },
  modalStatusBodyWarn: { fontSize: 13, color: "#c2410c", lineHeight: 19, marginTop: 4, fontWeight: "600" },
  modalLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "stretch",
    marginTop: 12,
    backgroundColor: "#4f46e5",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    justifyContent: "center",
  },
  modalLinkBtnSecondary: {
    backgroundColor: "#fff",
    borderWidth: 2,
    borderColor: "#bfdbfe",
    marginTop: 10,
  },
  modalLinkBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  modalLinkBtnTextSecondary: { color: "#1d4ed8", fontWeight: "800", fontSize: 13 },
  modalTextLink: { marginTop: 12, alignSelf: "center", paddingVertical: 6 },
  modalTextLinkLabel: { fontSize: 13, fontWeight: "700", color: "#4f46e5", textDecorationLine: "underline" },
  modalSoftHint: { fontSize: 12, color: "#64748b", marginBottom: 12, lineHeight: 18 },
  modalSectionIntro: { fontSize: 13, color: "#475569", lineHeight: 19, marginBottom: 6, fontWeight: "600" },
  modalSectionLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginBottom: 6,
    backgroundColor: "#fff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  detailIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
  },
  detailTextCol: { flex: 1, minWidth: 0 },
  detailLabel: { fontSize: 11, fontWeight: "700", color: "#64748b", textTransform: "uppercase", letterSpacing: 0.3 },
  detailValue: { fontSize: 15, color: "#0f172a", fontWeight: "600", marginTop: 4, lineHeight: 22 },
  modalClose: {
    marginTop: 18,
    alignSelf: "stretch",
    backgroundColor: "#1d4ed8",
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  modalCloseText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
