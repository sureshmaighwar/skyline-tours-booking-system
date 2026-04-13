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
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { SearchBar } from "@/components/ui";
import { AnimatedCard, FadeInViewDelayed } from "@/components/ui/Animated";
import { colors } from "@/components/ui/theme";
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

const REFRESH_MS = 28_000;

type FilterKey = "all" | "online" | "offline" | "low_battery";

export default function AdminDoorLocksScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isRTL = I18nManager.isRTL;
  const { width } = useWindowDimensions();
  const compact = width < 380;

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
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const {
    data: locksData,
    isLoading: locksLoading,
    isRefetching,
    refetch: refetchLocks,
    error: locksError,
  } = useQuery({
    queryKey: ["admin-door-locks", search, connectionParam],
    queryFn: () =>
      getAdminDoorLocks({
        search: search.trim() || undefined,
        connection_status: connectionParam,
        page_size: 50,
      }),
    enabled: queriesEnabled,
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const { data: syncData, refetch: refetchSync } = useQuery({
    queryKey: ["admin-cardlock-sync-events"],
    queryFn: () => getAdminCardLockSyncEvents({ page_size: 20 }),
    enabled: queriesEnabled,
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const locks = locksData?.results ?? [];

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

  const listHeader = useMemo(
    () => (
      <>
        <RoomLinkBanner onNavigateRooms={() => navigateToRooms()} t={t} />
        <SyncFeedSection
          events={syncEvents}
          t={t}
          queriesEnabled={queriesEnabled}
          onNavigateRooms={navigateToRooms}
        />
      </>
    ),
    [syncEvents, t, navigateToRooms, queriesEnabled]
  );

  const renderLock = useCallback(
    ({ item, index }: { item: AdminDoorLock; index: number }) => {
      const accent =
        item.status === "online" ? "#059669" : item.status === "offline" ? "#dc2626" : "#d97706";
      return (
        <FadeInViewDelayed delayMs={Math.min(index * 45, 420)}>
          <AnimatedCard
            onPress={() => router.push(`/(admin)/door-locks/${item.id}`)}
            style={[styles.card, { borderLeftColor: accent }]}
          >
            <View style={[styles.cardTop, isRTL && styles.rowReverse]}>
              <View style={styles.cardTitleBlock}>
                <View style={[styles.roomRow, isRTL && styles.rowReverse]}>
                  <MaterialCommunityIcons name="door" size={18} color="#1e3a8a" />
                  <Text style={styles.roomLabel}>
                    {t("ui.room")} {item.room_number ?? "—"}
                  </Text>
                </View>
                <Text style={styles.serial} numberOfLines={1}>
                  {item.lock_serial_number}
                </Text>
              </View>
              <StatusPill status={item.status} t={t} />
            </View>
            <View style={[styles.cardMeta, isRTL && styles.rowReverse]}>
              <Meta icon="battery-medium" label={`${item.battery_level ?? "—"}%`} />
              <Meta
                icon="clock-outline"
                label={
                  item.last_accessed
                    ? new Date(item.last_accessed).toLocaleString()
                    : t("admin.door_locks.no_recent_access", { defaultValue: "No recent access" })
                }
              />
            </View>
          </AnimatedCard>
        </FadeInViewDelayed>
      );
    },
    [isRTL, router, t]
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

  return (
    <View style={styles.screen}>
      <View style={[styles.statsRow, compact && styles.statsRowWrap]}>
        {[
          { icon: "lock-outline" as const, value: statsLoading ? "—" : String(stats?.total_locks ?? 0), label: t("admin.door_locks.total"), color: "#1e40af", delay: 0 },
          { icon: "wifi" as const, value: statsLoading ? "—" : String(stats?.online ?? 0), label: t("admin.door_locks.online"), color: "#059669", delay: 55 },
          { icon: "wifi-off" as const, value: statsLoading ? "—" : String(stats?.offline ?? 0), label: t("admin.door_locks.offline"), color: "#dc2626", delay: 110 },
          { icon: "battery-alert" as const, value: statsLoading ? "—" : String(stats?.low_battery ?? 0), label: t("admin.door_locks.low_battery"), color: "#d97706", delay: 165 },
          {
            icon: "cloud-sync-outline" as const,
            value: statsLoading ? "—" : String(stats?.sync_events_today ?? 0),
            label: t("admin.door_locks.sync_today", { defaultValue: "Sync today" }),
            color: "#7c3aed",
            delay: 220,
          },
        ].map((s) => (
          <FadeInViewDelayed key={s.label} delayMs={s.delay} style={{ flex: 1, minWidth: 72 }}>
            <StatBox icon={s.icon} value={s.value} label={s.label} color={s.color} />
          </FadeInViewDelayed>
        ))}
      </View>

      <SearchBar
        value={search}
        onChangeText={setSearch}
        placeholder={t("admin.door_locks.search_placeholder", { defaultValue: "Search room or serial…" })}
        containerClassName="mb-2"
      />

      <View style={[styles.chipsRow, isRTL && styles.rowReverse]}>
        {filters.map((f) => (
          <Pressable
            key={f.key}
            onPress={() => setFilter(f.key)}
            style={[styles.chip, filter === f.key && styles.chipOn]}
          >
            <Text style={[styles.chipText, filter === f.key && styles.chipTextOn]}>{f.label}</Text>
          </Pressable>
        ))}
      </View>

      {locksError ? (
        <View style={styles.centered}>
          <MaterialCommunityIcons name="shield-alert-outline" size={40} color={colors.error} />
          <Text style={styles.errText}>
            {axios.isAxiosError(locksError) && locksError.response?.status === 401
              ? t("admin.door_locks.session_expired", { defaultValue: "Session expired. Sign in again." })
              : axios.isAxiosError(locksError) && locksError.response?.status === 403
                ? t("admin.door_locks.forbidden")
                : t("errors.network_error")}
          </Text>
        </View>
      ) : locksLoading && !locks.length ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#1e40af" />
        </View>
      ) : (
        <FlatList
          data={locks}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderLock}
          ListHeaderComponent={listHeader}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={onRefresh} tintColor="#1e40af" />
          }
          ListEmptyComponent={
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
          }
        />
      )}
    </View>
  );
}

function StatBox({
  icon,
  value,
  label,
  color,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  value: string;
  label: string;
  color: string;
}) {
  return (
    <View style={styles.statBox}>
      <MaterialCommunityIcons name={icon} size={20} color={color} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function StatusPill({
  status,
  t,
}: {
  status: AdminDoorLock["status"];
  t: (k: string, o?: object) => string;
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

function Meta({ icon, label }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string }) {
  return (
    <View style={styles.metaItem}>
      <MaterialCommunityIcons name={icon} size={16} color="#64748b" />
      <Text style={styles.metaText}>{label}</Text>
    </View>
  );
}

function RoomLinkBanner({
  onNavigateRooms,
  t,
}: {
  onNavigateRooms: () => void;
  t: (k: string, o?: object) => string;
}) {
  return (
    <FadeInViewDelayed delayMs={0}>
      <View style={styles.linkBanner}>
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
        <Pressable onPress={onNavigateRooms} style={({ pressed }) => [styles.linkBannerBtn, pressed && { opacity: 0.9 }]}>
          <MaterialCommunityIcons name="bed-king-outline" size={20} color="#fff" />
          <Text style={styles.linkBannerBtnText}>{t("admin.door_locks.open_rooms", { defaultValue: "Rooms" })}</Text>
        </Pressable>
      </View>
    </FadeInViewDelayed>
  );
}

function SyncFeedSection({
  events,
  t,
  onNavigateRooms,
  queriesEnabled,
}: {
  events: CardLockSyncEvent[];
  t: (k: string, o?: object) => string;
  onNavigateRooms: (opts?: { prefillRoom?: string; openAdd?: boolean }) => void;
  queriesEnabled: boolean;
}) {
  const [selected, setSelected] = useState<CardLockSyncEvent | null>(null);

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
        <View style={{ flex: 1 }}>
          <Text style={styles.syncTitle}>
            {t("admin.door_locks.sync_feed_title", { defaultValue: "CardLock sync (recent)" })}
          </Text>
          <Text style={styles.syncSubtitle}>
            {t("admin.door_locks.sync_subtitle", { defaultValue: "Live feed · tap a card for a readable summary" })}
          </Text>
        </View>
      </View>
      {events.length === 0 ? (
        <Text style={styles.syncEmpty}>
          {t("admin.door_locks.sync_empty", {
            defaultValue: "No sync events yet. Set website_sync api.events_endpoint to /api/integrations/cardlock/events/ and CARDLOCK_INGEST_SECRET in .env.",
          })}
        </Text>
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
                    <View style={styles.syncCardTopRow}>
                      <View style={styles.syncCardHeaderRow}>
                        <MaterialCommunityIcons name={evIcon as any} size={20} color="#1e3a8a" />
                        <Text style={styles.syncTable} numberOfLines={1}>
                          {ev.source_table}
                        </Text>
                      </View>
                      <View style={[styles.syncTypeChipFloat, { backgroundColor: evTone.bg }]}>
                        <Text style={[styles.syncTypeChipText, { color: evTone.fg }]}>{evTone.label}</Text>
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
  screen: { flex: 1, paddingHorizontal: 16, paddingTop: 8, backgroundColor: "#f1f5f9" },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
    justifyContent: "space-between",
  },
  statsRowWrap: { flexWrap: "wrap" },
  statBox: {
    flex: 1,
    minWidth: 72,
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    gap: 4,
    ...Platform.select({
      ios: {
        shadowColor: "#0f172a",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
      },
      android: { elevation: 3 },
      default: {},
    }),
  },
  statValue: { fontSize: 18, fontWeight: "800", color: "#0f172a" },
  statLabel: { fontSize: 10, fontWeight: "600", color: "#64748b", textAlign: "center" },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  chipOn: { backgroundColor: "#1d4ed8", borderColor: "#1d4ed8" },
  chipText: { fontSize: 12, fontWeight: "600", color: "#475569" },
  chipTextOn: { color: "#fff" },
  listContent: { paddingBottom: 24, gap: 10 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderLeftWidth: 4,
    marginBottom: 10,
    overflow: "hidden",
    ...Platform.select({
      ios: {
        shadowColor: "#0f172a",
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.07,
        shadowRadius: 12,
      },
      android: { elevation: 4 },
      default: {},
    }),
  },
  roomRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 },
  cardTitleBlock: { flex: 1, marginRight: 8 },
  roomLabel: { fontSize: 16, fontWeight: "800", color: "#1e3a8a" },
  serial: { fontSize: 12, color: "#64748b", marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: "700" },
  cardMeta: { flexDirection: "row", gap: 16 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, color: "#64748b", fontWeight: "600" },
  rowReverse: { flexDirection: "row-reverse" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  errText: { marginTop: 12, textAlign: "center", color: colors.gray600, ...adminStyles.statLabel },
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
    backgroundColor: "#e0e7ff",
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#c7d2fe",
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
  syncSection: { marginBottom: 18 },
  syncHeaderRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 12 },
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
  syncEmpty: { fontSize: 12, color: "#64748b", lineHeight: 18 },
  syncScroll: { gap: 12, paddingBottom: 8, paddingRight: 4 },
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
  syncCardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 6,
    marginLeft: 6,
  },
  syncCardHeaderRow: { flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 },
  syncTypeChipFloat: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  syncTypeChipText: { fontSize: 10, fontWeight: "800" },
  syncTable: { fontSize: 13, fontWeight: "800", color: "#1e3a8a", flex: 1 },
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
