/**
 * Rooms listing: page header, search, filters, sort, responsive grid, pagination, empty/error states.
 */
import React, { useCallback, useMemo, useState, useEffect, useRef } from "react";

import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  Pressable,
  useWindowDimensions,
  I18nManager,
  StyleSheet,
  Linking,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import axios from "axios";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Header } from "@/components/layout/Header";
import { FilterDrawer } from "@/components/rooms/FilterDrawer";
import { RoomsPageHeader } from "@/components/rooms/RoomsPageHeader";
import { SearchBar, Button, RoomCard, Modal, SlideUpViewDelayed, staggerDelay } from "@/components/ui";
import { getRooms, type GetRoomsResponse } from "@/services/rooms.service";
import type { Room } from "@/shared";
import {
  useRoomsFiltersStore,
  ROOMS_PAGE_SIZE,
  type SortOption,
  type ViewMode,
} from "@/store/roomsStore";
import { getErrorMessage } from "@/utils/errorHandler";

const PAD = 24;
const GAP = 24;

const SORT_OPTIONS: SortOption[] = ["price", "price_desc", "name", "newest", "popular"];

function sortToOrdering(sortBy: SortOption): string {
  switch (sortBy) {
    case "price":
      return "price_per_night";
    case "price_desc":
      return "-price_per_night";
    case "name":
      return "room_number";
    case "newest":
    case "popular":
      return "-id";
    case "rating":
      return "-id";
    default:
      return "price_per_night";
  }
}

function useDebouncedSearch(
  searchQuery: string,
  setSearchQuery: (q: string) => void,
  delayMs: number
) {
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const ref = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  const setDebounced = useCallback(
    (value: string) => {
      setLocalSearch(value);
      if (ref.current) clearTimeout(ref.current);
      ref.current = setTimeout(() => {
        setSearchQuery(value);
        ref.current = null;
      }, delayMs);
    },
    [setSearchQuery, delayMs]
  );

  return [localSearch, setDebounced] as const;
}

function RoomCardGrid({
  rooms,
  viewMode,
  numColumns,
  cardWidth,
  isRTL,
}: {
  rooms: Room[];
  viewMode: ViewMode;
  numColumns: number;
  cardWidth: number;
  isRTL: boolean;
}) {
  return (
    <View style={[styles.grid, { flexDirection: "row", flexWrap: "wrap" }]}>
      {rooms.map((item, index) => (
        <SlideUpViewDelayed
          key={item.id}
          delayMs={staggerDelay(index)}
          style={[
            styles.cardWrap,
            {
              width: numColumns > 1 ? cardWidth : undefined,
              marginRight: numColumns > 1 && index % numColumns !== numColumns - 1 && !isRTL ? GAP : 0,
              marginLeft: numColumns > 1 && index % numColumns !== numColumns - 1 && isRTL ? GAP : 0,
              marginBottom: GAP,
            },
          ]}
        >
          <RoomCard
            room={item}
            variant={viewMode}
            cardWidth={numColumns > 1 ? cardWidth : undefined}
            imageHeight={240}
          />
        </SlideUpViewDelayed>
      ))}
    </View>
  );
}

function SkeletonCard({ width }: { width?: number }) {
  return (
    <View style={[styles.skeletonCard, width != null && { width }]}>
      <View style={styles.skeletonImage} />
      <View style={styles.skeletonLine} />
      <View style={styles.skeletonLineShort} />
      <View style={styles.skeletonLine} />
    </View>
  );
}

export default function RoomsScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;

  const numColumns = width >= 1024 ? 3 : width >= 768 ? 2 : 1;
  const cardWidth =
    numColumns > 1 ? (width - PAD * 2 - GAP * (numColumns - 1)) / numColumns : width - PAD * 2;

  const {
    searchQuery,
    setSearchQuery,
    sortBy,
    setSortBy,
    viewMode,
    setViewMode,
    roomTypes,
    priceMin,
    priceMax,
    amenityIds,
    checkIn,
    checkOut,
    adults,
    children,
    clearFilters,
  } = useRoomsFiltersStore();

  const [localSearch, setLocalSearch] = useDebouncedSearch(searchQuery, setSearchQuery, 300);
  const [filterVisible, setFilterVisible] = useState(false);
  const [sortModalVisible, setSortModalVisible] = useState(false);

  const queryParams = useMemo(
    () => ({
      page_size: ROOMS_PAGE_SIZE,
      search: searchQuery.trim() || undefined,
      room_type: roomTypes.length > 0 ? roomTypes.join(",") : undefined,
      min_price: priceMin ?? undefined,
      max_price: priceMax ?? undefined,
      amenities: amenityIds.length > 0 ? amenityIds.join(",") : undefined,
      check_in: checkIn || undefined,
      check_out: checkOut || undefined,
      adults,
      children,
      ordering: sortToOrdering(sortBy),
    }),
    [
      searchQuery,
      sortBy,
      roomTypes,
      priceMin,
      priceMax,
      amenityIds,
      checkIn,
      checkOut,
      adults,
      children,
    ]
  );

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["rooms", "list", queryParams],
    queryFn: async ({ pageParam = 1 }) => {
      const res = await getRooms({ ...queryParams, page: pageParam });
      return { ...res, page: pageParam };
    },
    getNextPageParam: (lastPage: GetRoomsResponse & { page: number }) => {
      const loaded = lastPage.results?.length ?? 0;
      if (loaded < ROOMS_PAGE_SIZE) return undefined;
      return lastPage.page + 1;
    },
    initialPageParam: 1,
    staleTime: 2 * 60 * 1000,
  });

  const rooms = useMemo(() => {
    const pages = data?.pages ?? [];
    return pages.flatMap((p) => p.results ?? []);
  }, [data?.pages]);

  const totalCount = data?.pages?.[0]?.count ?? 0;
  const from = rooms.length === 0 ? 0 : 1;
  const to = rooms.length;

  const onRefresh = useCallback(() => refetch(), [refetch]);
  const onApplyFilters = useCallback(() => refetch(), [refetch]);
  const handleClearAndRefetch = useCallback(() => {
    clearFilters();
    refetch();
  }, [clearFilters, refetch]);

  if (isError && rooms.length === 0) {
    let errIcon: "wifi-off" | "cloud-alert-outline" | "alert-circle-outline" = "wifi-off";
    if (axios.isAxiosError(error)) {
      const st = error.response?.status;
      if (st !== undefined && st >= 500) errIcon = "cloud-alert-outline";
      else if (st !== undefined) errIcon = "alert-circle-outline";
    }
    const errMessage = getErrorMessage(error);
    return (
      <View style={styles.screen}>
        <Header title={t("rooms.title")} />
        <RoomsPageHeader />
        <View style={styles.errorState}>
          <MaterialCommunityIcons name={errIcon} size={64} color="#9ca3af" />
          <Text style={styles.errorTitle}>{t("rooms.error_title")}</Text>
          <Text style={styles.errorMessage}>{errMessage}</Text>
          <Button
            title={t("rooms.error_retry")}
            onPress={() => refetch()}
            variant="primary"
            className="mt-4"
          />
          <Pressable onPress={() => Linking.openURL("mailto:info@skylineegypttours.com")} style={styles.contactLink}>
            <Text style={styles.contactLinkText}>{t("rooms.contact_support")}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Header title={t("rooms.title")} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching && !isFetchingNextPage}
            onRefresh={onRefresh}
            tintColor="#1e40af"
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <RoomsPageHeader />

        <View style={[styles.toolbar, isRTL && styles.toolbarRTL]}>
          <SearchBar
            value={localSearch}
            onChangeText={setLocalSearch}
            onSearch={setSearchQuery}
            placeholder={t("rooms.search_placeholder")}
            debounceMs={300}
          />
          <View style={[styles.controls, isRTL && styles.controlsRTL]}>
            <Pressable
              onPress={() => setSortModalVisible(true)}
              hitSlop={8}
              style={({ pressed }) => [styles.controlBtn, pressed && styles.controlBtnPressed]}
            >
              <MaterialCommunityIcons name="sort" size={20} color="#1e40af" />
              <Text style={styles.controlBtnText}>{t(`rooms.sort_${sortBy}`)}</Text>
            </Pressable>
            <Pressable
              onPress={() => setViewMode(viewMode === "grid" ? "list" : "grid")}
              hitSlop={8}
              style={styles.iconBtn}
            >
              <MaterialCommunityIcons
                name={viewMode === "grid" ? "format-list-bulleted" : "view-grid-outline"}
                size={22}
                color="#374151"
              />
            </Pressable>
            <Pressable
              onPress={() => setFilterVisible(true)}
              hitSlop={8}
              style={({ pressed }) => [styles.filterBtn, pressed && styles.controlBtnPressed]}
            >
              <MaterialCommunityIcons name="filter-variant" size={20} color="#1e40af" />
              <Text style={styles.filterBtnText}>{t("rooms.filters.title")}</Text>
            </Pressable>
          </View>
        </View>

        {!isLoading && totalCount > 0 && (
          <Text style={styles.showingText}>
            {t("rooms.showing_range", { from: from || 1, to, total: totalCount })}
          </Text>
        )}

        {isLoading && rooms.length === 0 ? (
          <View style={[styles.grid, { flexDirection: "row", flexWrap: "wrap" }]}>
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <View
                key={i}
                style={[
                  styles.skeletonWrap,
                  numColumns > 1 && {
                    width: cardWidth,
                    marginRight: i % numColumns !== numColumns - 1 && !isRTL ? GAP : 0,
                    marginLeft: i % numColumns !== numColumns - 1 && isRTL ? GAP : 0,
                  },
                ]}
              >
                <SkeletonCard width={numColumns > 1 ? cardWidth : undefined} />
              </View>
            ))}
          </View>
        ) : rooms.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons name="bed-empty" size={72} color="#d1d5db" />
            <Text style={styles.emptyTitle}>{t("rooms.empty_title")}</Text>
            <Text style={styles.emptyMessage}>{t("rooms.no_rooms")}</Text>
            <View style={[styles.emptyActions, isRTL && styles.emptyActionsRTL]}>
              <Button
                title={t("rooms.empty_action")}
                onPress={handleClearAndRefetch}
                variant="outline"
                className="flex-1"
              />
              <Button
                title={t("rooms.browse_all")}
                onPress={handleClearAndRefetch}
                variant="primary"
                className="flex-1"
              />
            </View>
          </View>
        ) : (
          <>
            <RoomCardGrid
              rooms={rooms}
              viewMode={viewMode}
              numColumns={numColumns}
              cardWidth={cardWidth}
              isRTL={isRTL}
            />
            {hasNextPage && (
              <View style={styles.loadMoreWrap}>
                <Button
                  title={isFetchingNextPage ? t("common.loading") : t("rooms.load_more")}
                  onPress={() => fetchNextPage()}
                  variant="outline"
                  disabled={isFetchingNextPage}
                />
              </View>
            )}
          </>
        )}
      </ScrollView>

      <FilterDrawer visible={filterVisible} onClose={() => setFilterVisible(false)} onApply={onApplyFilters} />

      <Modal
        visible={sortModalVisible}
        onClose={() => setSortModalVisible(false)}
        title={t("rooms.sort")}
        scrollable={false}
      >
        {SORT_OPTIONS.map((opt) => (
          <Pressable
            key={opt}
            onPress={() => {
              setSortBy(opt);
              setSortModalVisible(false);
            }}
            style={[styles.sortItem, isRTL && styles.sortItemRTL]}
          >
            <Text style={styles.sortItemText}>{t(`rooms.sort_${opt}`)}</Text>
            {sortBy === opt && (
              <MaterialCommunityIcons name="check" size={22} color="#1e40af" />
            )}
          </Pressable>
        ))}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: PAD,
    paddingBottom: 40,
  },
  toolbar: {
    marginTop: 20,
    marginBottom: 12,
  },
  toolbarRTL: {
    flexDirection: "row-reverse",
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    gap: 8,
  },
  controlsRTL: {
    flexDirection: "row-reverse",
  },
  controlBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    minHeight: 44,
  },
  controlBtnPressed: {
    opacity: 0.8,
  },
  controlBtnText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#1e40af",
    marginLeft: 6,
  },
  iconBtn: {
    padding: 10,
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  filterBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "rgba(30, 64, 175, 0.1)",
    minHeight: 44,
  },
  filterBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1e40af",
    marginLeft: 6,
  },
  showingText: {
    fontSize: 14,
    color: "#6b7280",
    marginBottom: 16,
  },
  grid: {
    marginTop: 4,
  },
  cardWrap: {},
  loadMoreWrap: {
    marginTop: 24,
    alignItems: "center",
  },
  skeletonWrap: {
    marginBottom: GAP,
  },
  skeletonCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    overflow: "hidden",
  },
  skeletonImage: {
    height: 240,
    backgroundColor: "#e5e7eb",
  },
  skeletonLine: {
    height: 14,
    backgroundColor: "#e5e7eb",
    marginTop: 12,
    marginHorizontal: 16,
    borderRadius: 4,
  },
  skeletonLineShort: {
    height: 14,
    width: "50%",
    backgroundColor: "#e5e7eb",
    marginTop: 8,
    marginHorizontal: 16,
    borderRadius: 4,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 48,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#111827",
    marginTop: 20,
    marginBottom: 8,
  },
  emptyMessage: {
    fontSize: 15,
    color: "#6b7280",
    marginBottom: 24,
  },
  emptyActions: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
    maxWidth: 320,
  },
  emptyActionsRTL: {
    flexDirection: "row-reverse",
  },
  errorState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#111827",
    marginTop: 16,
    marginBottom: 8,
  },
  errorMessage: {
    fontSize: 15,
    color: "#6b7280",
    textAlign: "center",
    marginBottom: 8,
  },
  contactLink: {
    marginTop: 16,
    padding: 8,
  },
  contactLinkText: {
    fontSize: 14,
    color: "#1e40af",
    fontWeight: "500",
  },
  sortItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  sortItemRTL: {
    flexDirection: "row-reverse",
  },
  sortItemText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#111827",
  },
});
