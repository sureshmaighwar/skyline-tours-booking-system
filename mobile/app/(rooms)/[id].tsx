/**
 * Room detail: image gallery, header, quick info, price/booking (sticky on desktop), description,
 * amenities, availability, reviews, location, related. Sticky booking bar on mobile. RTL, pull-to-refresh.
 */
import React, { useState, useCallback, useRef, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  Pressable,
  useWindowDimensions,
  I18nManager,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  ImageGallery,
  RoomHeader,
  QuickInfoCards,
  PriceBookingSection,
  DescriptionSection,
  AmenitiesList,
  AvailabilityCalendar,
  ReviewsSection,
  LocationSection,
  RelatedRoomsSection,
} from "@/components/room-detail";
import { FadeInView, SlideDownView, SlideUpView } from "@/components/ui";
import {
  getRoomById,
  getRoomAvailability,
  getRoomReviews,
  getRooms,
  type RoomDetail,
  type DayStatus,
} from "@/services/rooms.service";
import type { Room } from "@/shared";

export default function RoomDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;
  const scrollRef = useRef<ScrollView>(null);

  const [checkIn, setCheckIn] = useState(() => new Date());
  const [checkOut, setCheckOut] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d;
  });
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [showBreakdown, setShowBreakdown] = useState(false);

  const roomId = id ?? "";
  const isDesktop = width >= 1024;

  const { data: room, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ["room", roomId],
    queryFn: () => getRoomById(roomId),
    enabled: !!roomId,
  });

  const checkInStr = checkIn.toISOString().split("T")[0];
  const checkOutStr = checkOut.toISOString().split("T")[0];

  const { data: availability = [], refetch: refetchAvailability } = useQuery({
    queryKey: ["room", roomId, "availability", checkInStr, checkOutStr],
    queryFn: () =>
      getRoomAvailability(roomId, { check_in: checkInStr, check_out: checkOutStr }),
    enabled: !!roomId && !!checkInStr && !!checkOutStr,
  });

  const {
    data: reviewsInfiniteData,
    refetch: refetchReviews,
    fetchNextPage: fetchNextReviewsPage,
    hasNextPage: hasNextReviewsPage,
    isFetchingNextPage: isFetchingNextReviews,
  } = useInfiniteQuery({
    queryKey: ["room", roomId, "reviews"],
    queryFn: ({ pageParam }) => getRoomReviews(roomId, pageParam as number),
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((acc, p) => acc + (p.results?.length ?? 0), 0);
      return loaded < (lastPage.count ?? 0) ? allPages.length + 1 : undefined;
    },
    initialPageParam: 1,
    enabled: !!roomId,
  });

  const reviewsList = useMemo(() => {
    const pages = reviewsInfiniteData?.pages ?? [];
    return pages.flatMap((p) => p.results ?? []);
  }, [reviewsInfiniteData?.pages]);

  const { data: relatedData } = useQuery({
    queryKey: ["room", roomId, "related"],
    queryFn: () => getRooms({ page_size: 6 }),
    enabled: !!roomId,
  });

  const onRefresh = useCallback(() => {
    refetch();
    refetchAvailability();
    refetchReviews();
  }, [refetch, refetchAvailability, refetchReviews]);

  const handleBookNow = useCallback(() => {
    router.push({
      pathname: "/(booking)/checkout",
      params: {
        roomId: String(room?.id ?? roomId),
        checkIn: checkInStr,
        checkOut: checkOutStr,
        adults: String(adults),
        children: String(children),
      },
    });
  }, [router, room, roomId, checkInStr, checkOutStr, adults, children]);

  const handleRelatedPress = useCallback(
    (r: Room) => router.push(`/(rooms)/${r.id}`),
    [router]
  );

  const scrollToTop = useCallback(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  const availabilityDays: DayStatus[] = availability.map((d) => ({
    date: d.date,
    status: d.status ?? (d.available ? "available" : "booked"),
    price: d.price,
  }));

  if (!roomId) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{t("errors.not_found")}</Text>
      </View>
    );
  }

  if (isError && !room) {
    return (
      <View style={[styles.centered, styles.centeredPad]}>
        <Text style={styles.errorTextCenter}>{t("errors.network_error")}</Text>
        <Pressable onPress={() => refetch()} style={styles.retryBtn}>
          <Text style={styles.retryBtnText}>{t("common.retry")}</Text>
        </Pressable>
      </View>
    );
  }

  if (isLoading && !room) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#1e40af" />
        <Text style={styles.loadingText}>{t("common.loading")}</Text>
      </View>
    );
  }

  const detail = room as RoomDetail | undefined;
  const roomTypeName =
    detail?.room_type && typeof detail.room_type === "object"
      ? detail.room_type.name
      : `Type ${detail?.room_type ?? ""}`;
  const priceNum = parseFloat(String(detail?.price_per_night ?? "0"), 10) || 0;
  const amenitiesList = Array.isArray(detail?.amenities) ? detail.amenities as { id: number; name: string }[] : [];
  const relatedRooms = (relatedData?.results ?? []).filter((r) => r.id !== detail?.id).slice(0, 6);
  const roomName = (detail as RoomDetail & { name?: string }).name ?? detail?.room_number;

  const bookingCard = (
    <PriceBookingSection
      pricePerNight={priceNum}
      checkIn={checkIn}
      checkOut={checkOut}
      setCheckIn={setCheckIn}
      setCheckOut={setCheckOut}
      adults={adults}
      children={children}
      setAdults={setAdults}
      setChildren={setChildren}
      showBreakdown={showBreakdown}
      setShowBreakdown={setShowBreakdown}
      cleaningFee={detail?.cleaning_fee}
      serviceFee={detail?.service_fee}
      minStayNights={detail?.min_stay_nights ?? 1}
      cancellationSummary={detail?.cancellation_summary}
      onBookNow={handleBookNow}
    />
  );

  const mainContent = (
    <>
      <FadeInView>
        <ImageGallery images={detail?.images ?? []} roomNumber={detail?.room_number} />
      </FadeInView>
      <View style={styles.content}>
        <SlideDownView>
          <RoomHeader
          roomNumber={detail?.room_number ?? ""}
          roomTypeName={roomTypeName}
          roomName={roomName}
          rating={detail?.rating}
          reviewCount={detail?.review_count}
          onWishlistPress={() => {}}
          isWishlisted={false}
        />
        </SlideDownView>
        <SlideUpView>
        <QuickInfoCards
          maxGuests={detail?.max_occupancy}
          bedrooms={(detail as RoomDetail & { bedrooms?: number }).bedrooms}
          bathrooms={(detail as RoomDetail & { bathrooms?: number }).bathrooms}
          sizeSqft={detail?.size_sqft}
          floor={detail?.floor_number}
          viewType={detail?.view_type}
        />
        </SlideUpView>
        {!isDesktop && bookingCard}
        <DescriptionSection description={detail?.description} highlights={[]} />
        <AmenitiesList amenities={amenitiesList} />
        <AvailabilityCalendar days={availabilityDays} minStayNights={detail?.min_stay_nights} />
        <ReviewsSection
          rating={detail?.rating}
          reviewCount={detail?.review_count}
          reviews={reviewsList}
          hasMore={hasNextReviewsPage ?? false}
          onLoadMore={() => fetchNextReviewsPage()}
          isLoadingMore={isFetchingNextReviews}
        />
        <LocationSection />
        <RelatedRoomsSection rooms={relatedRooms} onRoomPress={handleRelatedPress} />
      </View>
    </>
  );

  return (
    <View style={styles.container}>
      {isDesktop ? (
        <View style={[styles.desktopRow, isRTL && styles.desktopRowRTL]}>
          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={styles.contentWrap}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={onRefresh}
                tintColor="#1e40af"
              />
            }
          >
            {mainContent}
            <View style={{ height: 24 }} />
          </ScrollView>
          <View style={[styles.sidebar, isRTL && styles.sidebarRTL]}>
            {bookingCard}
          </View>
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.contentWrap}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={onRefresh}
              tintColor="#1e40af"
            />
          }
        >
          {mainContent}
          <View style={{ height: 100 }} />
        </ScrollView>
      )}

      {!isDesktop && (
        <View style={[styles.stickyBar, isRTL && styles.stickyBarRTL]}>
          <View>
            <Text style={styles.stickyPrice}>${priceNum}</Text>
            <Text style={styles.stickyPerNight}>{t("rooms.per_night")}</Text>
          </View>
          <Pressable onPress={handleBookNow} style={styles.stickyBtn}>
            <Text style={styles.stickyBtnText}>{t("booking.book_now")}</Text>
          </Pressable>
        </View>
      )}

      <Pressable
        onPress={scrollToTop}
        style={[styles.scrollTop, isRTL && styles.scrollTopRTL]}
        accessibilityLabel={t("common.scroll_to_top")}
      >
        <MaterialCommunityIcons name="arrow-up" size={24} color="#fff" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f9fafb" },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f9fafb",
  },
  centeredPad: { paddingHorizontal: 24 },
  errorText: { fontSize: 16, color: "#6b7280" },
  errorTextCenter: { fontSize: 16, color: "#6b7280", textAlign: "center", marginBottom: 16 },
  loadingText: { fontSize: 14, color: "#6b7280", marginTop: 16 },
  retryBtn: { backgroundColor: "#1e40af", paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  retryBtnText: { color: "#fff", fontWeight: "600" },
  desktopRow: {
    flex: 1,
    flexDirection: "row",
  },
  desktopRowRTL: { flexDirection: "row-reverse" },
  scroll: { flex: 1 },
  contentWrap: { paddingBottom: 24 },
  content: { paddingBottom: 0 },
  sidebar: {
    width: 400,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 24,
  },
  sidebarRTL: {},
  stickyBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 -4px 12px rgba(0,0,0,0.06)" }
      : { shadowColor: "#000", shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 8 }),
  },
  stickyBarRTL: { flexDirection: "row-reverse" },
  stickyPrice: { fontSize: 20, fontWeight: "700", color: "#1e40af" },
  stickyPerNight: { fontSize: 12, color: "#6b7280" },
  stickyBtn: {
    backgroundColor: "#1e40af",
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    minHeight: 48,
    justifyContent: "center",
  },
  stickyBtnText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  scrollTop: {
    position: "absolute",
    bottom: 100,
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(30, 64, 175, 0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
  scrollTopRTL: { right: undefined, left: 16 },
});
