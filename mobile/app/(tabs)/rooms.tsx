/**
 * Rooms listing: page header, search, filters, sort, responsive grid, pagination, empty/error states.
 */
import React, { useCallback, useMemo, useState, useEffect, useRef } from "react";

import {
  View,
  Text,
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

import { GuestAppShell } from "@/components/layout/GuestAppShell";
import { GuestHero, GuestToolbar } from "@/components/guest";
import { AppliedFilterChips } from "@/components/rooms/AppliedFilterChips";
import { FilterDrawer } from "@/components/rooms/FilterDrawer";
import { Button, RoomCard, Modal } from "@/components/ui";
import { colors, guestLayout, surfaces } from "@/components/ui/theme";
import { getRooms, type GetRoomsResponse } from "@/services/rooms.service";
import type { Room } from "@/shared";
import {
  useRoomsFiltersStore,
  ROOMS_PAGE_SIZE,
  type SortOption,
  type ViewMode,
} from "@/store/roomsStore";
import { getErrorMessage } from "@/utils/errorHandler";

const GAP = 16;
const GRID_IMAGE_HEIGHT = 168;
const LIST_IMAGE_HEIGHT = 140;

function roomsGridLayout(windowWidth: number) {
  const contentWidth = Math.min(windowWidth, guestLayout.maxWidth) - guestLayout.pagePadding * 2;
  const numColumns =
    contentWidth >= 1200 ? 4 : contentWidth >= 900 ? 3 : contentWidth >= 560 ? 2 : 1;
  const cardWidth =
    numColumns > 1
      ? (contentWidth - GAP * (numColumns - 1)) / numColumns
      : contentWidth;
  return { numColumns, cardWidth, contentWidth };
}

const SORT_OPTIONS: SortOption[] = ["price", "price_desc", "name", "newest", "popular"];

function sortToOrdering(sortBy: SortOption): string {
  switch (sortBy) {
    case "price":
      return "price_per_night";
    case "price_desc":
      return "-price_per_night";
    case "name":
      return "room_name";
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
  const isList = viewMode === "list";

  return (
    <View
      style={[
        styles.grid,
        isList
          ? styles.gridList
          : { flexDirection: "row", flexWrap: "wrap" },
      ]}
    >
      {rooms.map((item, index) => (
        <View
          key={item.id}
          style={[
            styles.cardWrap,
            isList
              ? styles.cardWrapList
              : {
                  width: cardWidth,
                  marginRight:
                    numColumns > 1 && index % numColumns !== numColumns - 1 && !isRTL ? GAP : 0,
                  marginLeft:
                    numColumns > 1 && index % numColumns !== numColumns - 1 && isRTL ? GAP : 0,
                  marginBottom: GAP,
                },
          ]}
        >
          <RoomCard
            room={item}
            variant={viewMode}
            cardWidth={!isList ? cardWidth : undefined}
            imageHeight={isList ? LIST_IMAGE_HEIGHT : GRID_IMAGE_HEIGHT}
          />
        </View>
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

  const { numColumns, cardWidth } = roomsGridLayout(width);

  const {
    searchQuery,
    setSearchQuery,
    sortBy,
    setSortBy,
    viewMode,
    setViewMode,
    roomTypes,
    toggleRoomType,
    priceMin,
    priceMax,
    setPriceRange,
    amenityIds,
    toggleAmenity,
    checkIn,
    checkOut,
    setCheckIn,
    setCheckOut,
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
      is_available: true,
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
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const rooms = useMemo(() => {
    const pages = data?.pages ?? [];
    return pages.flatMap((p) => p.results ?? []);
  }, [data?.pages]);

  const totalCount = data?.pages?.[0]?.count ?? 0;
  const from = rooms.length === 0 ? 0 : 1;
  const to = rooms.length;

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (roomTypes.length) n += 1;
    if (priceMin != null || priceMax != null) n += 1;
    if (amenityIds.length) n += 1;
    if (checkIn || checkOut) n += 1;
    return n;
  }, [roomTypes.length, priceMin, priceMax, amenityIds.length, checkIn, checkOut]);

  const onRefresh = useCallback(() => refetch(), [refetch]);
  const onApplyFilters = useCallback(() => refetch(), [refetch]);
  const handleClearAndRefetch = useCallback(() => {
    clearFilters();
    refetch();
  }, [clearFilters, refetch]);

  const listCrumbs = [
    { label: t("rooms.breadcrumb_home"), href: "/(tabs)" },
    { label: t("rooms.breadcrumb_rooms") },
  ];

  const refreshControl = (
    <RefreshControl
      refreshing={isRefetching && !isFetchingNextPage}
      onRefresh={onRefresh}
      tintColor={colors.primary}
    />
  );

  if (isError && rooms.length === 0) {
    let errIcon: "wifi-off" | "weather-cloudy-alert" | "alert-circle-outline" = "wifi-off";
    if (axios.isAxiosError(error)) {
      const st = error.response?.status;
      if (st !== undefined && st >= 500) errIcon = "weather-cloudy-alert";
      else if (st !== undefined) errIcon = "alert-circle-outline";
    }
    const errMessage = getErrorMessage(error);
    return (
      <GuestAppShell scrollMode="shell" breadcrumbs={listCrumbs} refreshControl={refreshControl}>
        <GuestHero title={t("rooms.page_title")} subtitle={t("rooms.page_subtitle")} compact />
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
      </GuestAppShell>
    );
  }

  return (
    <GuestAppShell scrollMode="shell" breadcrumbs={listCrumbs} refreshControl={refreshControl}>
      <View style={styles.pageInner}>
        <GuestHero title={t("rooms.page_title")} subtitle={t("rooms.page_subtitle")} compact />

        <GuestToolbar
          sticky
          searchValue={localSearch}
          onSearchChange={setLocalSearch}
          searchPlaceholder={t("rooms.search_placeholder")}
          sortLabel={t(`rooms.sort_${sortBy}`)}
          onSortPress={() => setSortModalVisible(true)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onFiltersPress={() => setFilterVisible(true)}
          filterCount={activeFilterCount}
        />

        {activeFilterCount > 0 ? (
          <AppliedFilterChips
            roomTypes={roomTypes}
            priceMin={priceMin}
            priceMax={priceMax}
            amenityIds={amenityIds}
            checkIn={checkIn}
            checkOut={checkOut}
            isRTL={isRTL}
            onClearAll={handleClearAndRefetch}
            onClearRoomType={(type) => toggleRoomType(type)}
            onClearPrice={() => setPriceRange(null, null)}
            onClearAmenity={(id) => toggleAmenity(id)}
            onClearDates={() => {
              setCheckIn(null);
              setCheckOut(null);
            }}
          />
        ) : null}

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
      </View>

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
    </GuestAppShell>
  );
}

const styles = StyleSheet.create({
  pageInner: {
    paddingBottom: 8,
  },
  showingText: {
    fontSize: 14,
    color: "#6b7280",
    marginBottom: 16,
  },
  grid: {
    marginTop: 4,
  },
  gridList: {
    flexDirection: "column",
    gap: 16,
  },
  cardWrap: {},
  cardWrapList: {
    width: "100%",
    alignSelf: "stretch",
  },
  loadMoreWrap: {
    marginTop: 24,
    alignItems: "center",
    marginBottom: 16,
  },
  skeletonWrap: {
    marginBottom: GAP,
  },
  skeletonCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    overflow: "hidden",
    width: "100%",
  },
  skeletonImage: {
    height: GRID_IMAGE_HEIGHT,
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
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    minHeight: 280,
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
