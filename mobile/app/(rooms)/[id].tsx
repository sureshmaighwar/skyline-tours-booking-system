/**
 * Room detail: image gallery, header, quick info, price/booking (sticky on desktop), description,
 * amenities, availability, reviews, location, related. Sticky booking bar on mobile. RTL, pull-to-refresh.
 */
import React, { useState, useCallback, useRef, useMemo, useEffect } from "react";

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
  LayoutAnimation,
  UIManager,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import axios from "axios";
import { addDays, startOfDay } from "date-fns";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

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
import { FadeInView, FadeInViewDelayed, SlideDownView, SlideUpView, SlideUpViewDelayed } from "@/components/ui";
import {
  getRoomById,
  getRoomAvailability,
  getRoomReviews,
  getRooms,
  roomImageUrlList,
  roomImagesFingerprint,
  type AvailabilityDay,
  type RoomDetail,
} from "@/services/rooms.service";
import type { Room } from "@/shared";
import { formatCurrency } from "@/utils/currency";
import { toYmdLocal } from "@/utils/dateYmd";
import { getErrorMessage } from "@/utils/errorHandler";
import { isValidRoomLookupId } from "@/utils/roomId";

const EMPTY_IMAGES: string[] = [];

/** Match `AvailabilityCalendar` grid length — fetch per-day availability for this window (not only the current booking range). */
const ROOM_CALENDAR_AVAILABILITY_HORIZON_DAYS = 90;

export default function RoomDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;
  const scrollRef = useRef<ScrollView>(null);
  const sectionOffsets = useRef<Record<string, number>>({});
  const scrollRafRef = useRef<number | null>(null);
  const lastScrollYRef = useRef(0);

  const [checkIn, setCheckIn] = useState(() => startOfDay(new Date()));
  const [checkOut, setCheckOut] = useState(() => addDays(startOfDay(new Date()), 1));
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [activeAnchor, setActiveAnchor] = useState("overview");
  const [wishlisted, setWishlisted] = useState(false);
  useEffect(() => {
    if (Platform.OS === "android" && (UIManager as any).setLayoutAnimationEnabledExperimental) {
      (UIManager as any).setLayoutAnimationEnabledExperimental(true);
    }
    return () => {
      if (scrollRafRef.current != null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const roomId = id ?? "";
  const roomIdOk = isValidRoomLookupId(roomId);
  const isDesktop = width >= 1024;

  const { data: room, isLoading, isError, error, refetch, isRefetching } = useQuery<RoomDetail>({
    queryKey: ["room", "detail", roomId],
    queryFn: () => getRoomById(roomId),
    enabled: !!roomId && roomIdOk,
  });

  const checkInStr = toYmdLocal(checkIn);
  const checkOutStr = toYmdLocal(checkOut);

  const calendarAvailabilityRange = useMemo(() => {
    const start = startOfDay(new Date());
    return {
      checkInStr: toYmdLocal(start),
      checkOutStr: toYmdLocal(addDays(start, ROOM_CALENDAR_AVAILABILITY_HORIZON_DAYS)),
    };
  }, []);

  const minStayForRange = room?.min_stay_nights ?? 1;

  const embeddedCalendar = room?.availability_calendar;
  const hasEmbeddedCalendar =
    Array.isArray(embeddedCalendar) && embeddedCalendar.length > 0;

  useEffect(() => {
    if (!roomIdOk) return;
    const minN = Math.max(1, minStayForRange);
    const a = startOfDay(checkIn);
    const b = startOfDay(checkOut);
    const minB = addDays(a, minN);
    if (b.getTime() <= a.getTime() || b.getTime() < minB.getTime()) {
      setCheckOut(minB);
    }
  }, [checkIn, checkOut, roomIdOk, minStayForRange]);

  const setCheckInNormalized = useCallback(
    (d: Date) => {
      setCheckIn(d);
      const minN = Math.max(1, room?.min_stay_nights ?? 1);
      setCheckOut((prev) => {
        const minB = addDays(startOfDay(d), minN);
        const pb = startOfDay(prev);
        if (pb.getTime() <= startOfDay(d).getTime() || pb.getTime() < minB.getTime()) {
          return minB;
        }
        return prev;
      });
    },
    [room?.min_stay_nights]
  );

  const {
    data: availabilityBox,
    refetch: refetchAvailability,
    isError: isAvailabilityQueryError,
  } = useQuery({
    queryKey: [
      "room",
      roomId,
      "availability",
      "calendar",
      calendarAvailabilityRange.checkInStr,
      calendarAvailabilityRange.checkOutStr,
    ],
    queryFn: async (): Promise<{ rows: AvailabilityDay[]; endpointMissing: boolean }> => {
      try {
        const rows = await getRoomAvailability(roomId, {
          check_in: calendarAvailabilityRange.checkInStr,
          check_out: calendarAvailabilityRange.checkOutStr,
        });
        return { rows, endpointMissing: false };
      } catch (e) {
        if (axios.isAxiosError(e) && e.response?.status === 404) {
          return { rows: [], endpointMissing: true };
        }
        throw e;
      }
    },
    enabled: !!roomId && roomIdOk && !!room && !hasEmbeddedCalendar,
  });

  const availability = hasEmbeddedCalendar
    ? (embeddedCalendar as AvailabilityDay[])
    : (availabilityBox?.rows ?? []);
  const availabilityCalendarUnknown = hasEmbeddedCalendar
    ? false
    : (availabilityBox?.endpointMissing ?? false) || isAvailabilityQueryError;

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
    enabled: !!roomId && roomIdOk,
  });

  const reviewsList = useMemo(() => {
    const pages = reviewsInfiniteData?.pages ?? [];
    return pages.flatMap((p) => p.results ?? []);
  }, [reviewsInfiniteData?.pages]);

  /** Must run before any early return — same hook order on loading vs loaded. */
  const galleryImages = useMemo(
    () => roomImageUrlList(room ?? undefined),
    [room]
  );

  const { data: relatedData } = useQuery({
    queryKey: ["room", roomId, "related"],
    queryFn: () => getRooms({ page_size: 6 }, { skipAuth: true }),
    enabled: !!roomId && roomIdOk,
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
  const scrollToSection = useCallback((sectionKey: string) => {
    const y = sectionOffsets.current[sectionKey];
    if (typeof y === "number") {
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 84), animated: true });
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setActiveAnchor(sectionKey);
    }
  }, []);
  const handleScroll = useCallback((y: number) => {
    lastScrollYRef.current = y;
    if (scrollRafRef.current != null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const yPos = lastScrollYRef.current;
    const sectionOrder = ["overview", "amenities", "availability", "reviews", "location"];
    const withOffsets = sectionOrder
      .map((key) => ({ key, y: sectionOffsets.current[key] }))
      .filter((s): s is { key: string; y: number } => typeof s.y === "number")
      .sort((a, b) => a.y - b.y);
    if (withOffsets.length === 0) return;
    const probe = yPos + 120;
    let current = withOffsets[0].key;
    for (const section of withOffsets) {
      if (probe >= section.y) current = section.key;
      else break;
    }
      if (current !== activeAnchor) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setActiveAnchor(current);
      }
    });
  }, [activeAnchor]);

  const availabilityDays = availability.map((d) => ({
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

  if (!roomIdOk) {
    return <Redirect href="/(tabs)/rooms" />;
  }

  if (isError && !room) {
    return (
      <View style={[styles.centered, styles.centeredPad]}>
        <Text style={styles.errorTextCenter}>{getErrorMessage(error)}</Text>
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
    detail?.room_type_name?.trim() ||
    (detail?.room_type && typeof detail.room_type === "object"
      ? (detail.room_type as { type?: string; name?: string }).type ||
        (detail.room_type as { type?: string; name?: string }).name
      : undefined) ||
    (detail?.room_type != null ? String(detail.room_type) : "") ||
    "—";
  const priceNum = parseFloat(String(detail?.price_per_night ?? "0")) || 0;
  const amenitiesList = (() => {
    const raw = detail?.amenities;
    if (!Array.isArray(raw)) return [];
    const arr = raw as unknown[];
    return arr
      .map((a: unknown, i: number) => {
        if (typeof a === "string") return { id: i + 1, name: a.trim() };
        if (a && typeof a === "object" && "name" in a) {
          const name = String((a as { name?: string }).name ?? "").trim();
          return name ? { id: (a as { id?: number }).id ?? i + 1, name } : null;
        }
        return null;
      })
      .filter((x): x is { id: number; name: string } => x != null && Boolean(x.name));
  })();
  const relatedRooms = (relatedData?.results ?? []).filter((r) => r.id !== detail?.id).slice(0, 6);
  const roomName =
    (detail as RoomDetail & { name?: string }).name?.trim() ||
    detail?.room_name?.trim() ||
    detail?.room_number ||
    "";
  const buildingAddress = detail?.building_address ?? detail?.building_name ?? undefined;
  const aboutDescription = (() => {
    const d = detail?.description != null ? String(detail.description).trim() : "";
    if (d) return d;
    const n = detail?.room_name != null ? String(detail.room_name).trim() : "";
    return n || undefined;
  })();

  const bookingCard = (
    <PriceBookingSection
      pricePerNight={priceNum}
      checkIn={checkIn}
      checkOut={checkOut}
      setCheckIn={setCheckInNormalized}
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

  const sectionCard = (children: React.ReactNode, style?: object) => (
    <View style={[styles.sectionCard, style]}>{children}</View>
  );

  const mainContent = (
    <>
      <FadeInView>
        <View style={styles.heroShell}>
          <View style={styles.heroAccent} pointerEvents="none" />
          <ImageGallery images={galleryImages.length ? galleryImages : EMPTY_IMAGES} roomNumber={detail?.room_number} />
        </View>
      </FadeInView>
      <View style={styles.content}>
        <SlideDownView>
          <RoomHeader
          roomNumber={detail?.room_number ?? ""}
          roomTypeName={roomTypeName}
          roomName={roomName}
          rating={detail?.rating}
          reviewCount={detail?.review_count}
          onWishlistPress={() => setWishlisted((w) => !w)}
          isWishlisted={wishlisted}
          onReviewCountPress={() => scrollToSection("reviews")}
        />
        </SlideDownView>
        <FadeInViewDelayed delayMs={80}>
          <View style={[styles.anchorRow, isRTL && styles.anchorRowRTL]}>
            {[
              { key: "overview", label: "Overview" },
              { key: "amenities", label: t("rooms.amenities") },
              { key: "availability", label: t("rooms.availability") },
              { key: "reviews", label: t("rooms.reviews") },
              { key: "location", label: t("room_detail.location") },
            ].map((item) => (
              <Pressable
                key={item.key}
                onPress={() => scrollToSection(item.key)}
                style={({ pressed, hovered }) => [
                  styles.anchorChip,
                  activeAnchor === item.key && styles.anchorChipSelected,
                  (pressed || (Platform.OS === "web" && hovered)) && styles.anchorChipActive,
                ]}
              >
                <Text style={[styles.anchorChipText, activeAnchor === item.key && styles.anchorChipTextSelected]}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </FadeInViewDelayed>
        <SlideUpViewDelayed delayMs={120}>
          {sectionCard(
            <View onLayout={(e) => { sectionOffsets.current.overview = e.nativeEvent.layout.y; }}>
              <QuickInfoCards
                maxGuests={detail?.max_occupancy}
                sizeSqft={detail?.room_size_sqft ?? detail?.size_sqft}
                areaM2={detail?.area_m2 != null ? Number(detail.area_m2) : undefined}
                floor={detail?.floor_number != null ? Number(detail.floor_number) : undefined}
                viewType={detail?.view_type}
              />
            </View>
          )}
        </SlideUpViewDelayed>
        {!isDesktop && <View style={styles.mobileBookingWrap}>{bookingCard}</View>}
        <SlideUpViewDelayed delayMs={180}>
          {sectionCard(<DescriptionSection description={aboutDescription ?? undefined} highlights={[]} />)}
        </SlideUpViewDelayed>
        <SlideUpViewDelayed delayMs={240}>
          {sectionCard(
            <View onLayout={(e) => { sectionOffsets.current.amenities = e.nativeEvent.layout.y; }}>
              <AmenitiesList amenities={amenitiesList} />
            </View>
          )}
        </SlideUpViewDelayed>
        <SlideUpViewDelayed delayMs={300}>
          {sectionCard(
            <View onLayout={(e) => { sectionOffsets.current.availability = e.nativeEvent.layout.y; }}>
              <AvailabilityCalendar
                days={availabilityDays}
                availabilityUnknown={availabilityCalendarUnknown}
                minStayNights={detail?.min_stay_nights ?? 1}
                checkIn={checkIn}
                checkOut={checkOut}
                onChangeRange={(ci, co) => {
                  const minN = Math.max(1, detail?.min_stay_nights ?? 1);
                  let a = startOfDay(ci);
                  let b = startOfDay(co);
                  const minB = addDays(a, minN);
                  if (b.getTime() <= a.getTime() || b.getTime() < minB.getTime()) {
                    b = minB;
                  }
                  setCheckIn(a);
                  setCheckOut(b);
                }}
              />
            </View>
          )}
        </SlideUpViewDelayed>
        <SlideUpViewDelayed delayMs={360}>
          {sectionCard(
            <View onLayout={(e) => { sectionOffsets.current.reviews = e.nativeEvent.layout.y; }}>
              <ReviewsSection
                rating={detail?.rating}
                reviewCount={detail?.review_count}
                reviews={reviewsList}
                hasMore={hasNextReviewsPage ?? false}
                onLoadMore={() => fetchNextReviewsPage()}
                isLoadingMore={isFetchingNextReviews}
              />
            </View>
          )}
        </SlideUpViewDelayed>
        <SlideUpViewDelayed delayMs={420}>
          {sectionCard(
            <View onLayout={(e) => { sectionOffsets.current.location = e.nativeEvent.layout.y; }}>
              <LocationSection address={buildingAddress} />
            </View>
          )}
        </SlideUpViewDelayed>
        <SlideUpViewDelayed delayMs={480}>
          {sectionCard(
            <RelatedRoomsSection
              rooms={relatedRooms}
              onRoomPress={handleRelatedPress}
              onViewAllPress={() => router.push("/(tabs)/rooms")}
            />
          )}
        </SlideUpViewDelayed>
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
            onScroll={(e) => handleScroll(e.nativeEvent.contentOffset.y)}
            scrollEventThrottle={16}
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={onRefresh}
                tintColor="#1e40af"
              />
            }
          >
            <View style={styles.desktopMainInner}>{mainContent}</View>
            <View style={{ height: 16 }} />
          </ScrollView>
          <View style={[styles.sidebar, isRTL && styles.sidebarRTL]}>
            <View style={styles.sidebarSticky}>{bookingCard}</View>
          </View>
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.contentWrap}
          showsVerticalScrollIndicator={false}
          onScroll={(e) => handleScroll(e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={onRefresh}
              tintColor="#1e40af"
            />
          }
        >
          <View style={styles.mobileMainInner}>{mainContent}</View>
          <View style={{ height: 100 }} />
        </ScrollView>
      )}

      {!isDesktop && (
        <View style={[styles.stickyBar, isRTL && styles.stickyBarRTL]}>
          <View>
            <Text style={styles.stickyLabel}>{t("room_detail.stayline_price")}</Text>
            <Text style={styles.stickyPrice}>{formatCurrency(priceNum)}</Text>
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
  container: { flex: 1, backgroundColor: "#f1f3f9" },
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
  heroShell: {
    position: "relative",
    paddingBottom: 8,
    ...(Platform.OS === "web"
      ? {
          marginHorizontal: 8,
          marginTop: 4,
          borderRadius: 24,
          overflow: "hidden",
          backgroundColor: "rgba(238, 242, 255, 0.9)",
          boxShadow: "0 24px 60px rgba(30, 58, 138, 0.08)",
        }
      : {
          backgroundColor: "#eef2ff",
        }),
  },
  heroAccent: {
    position: "absolute",
    left: "12%",
    right: "12%",
    top: 8,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#c7d2fe",
    opacity: 0.85,
  },
  desktopRow: {
    flex: 1,
    flexDirection: "row",
    gap: 24,
    paddingHorizontal: 20,
    paddingTop: 20,
    maxWidth: 1680,
    alignSelf: "center",
    width: "100%",
  },
  desktopRowRTL: { flexDirection: "row-reverse" },
  scroll: { flex: 1 },
  contentWrap: { paddingBottom: 24 },
  desktopMainInner: {
    maxWidth: 980,
    width: "100%",
    alignSelf: "center",
  },
  mobileMainInner: {
    width: "100%",
  },
  content: { paddingBottom: 0 },
  anchorRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 24,
    marginBottom: 12,
  },
  anchorRowRTL: { flexDirection: "row-reverse" },
  anchorChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 2px 8px rgba(15,23,42,0.04)" }
      : { elevation: 1 }),
  },
  anchorChipActive: {
    backgroundColor: "#f8fafc",
    transform: [{ translateY: -1 }],
  },
  anchorChipSelected: {
    backgroundColor: "#1e3a8a",
    borderColor: "#1e3a8a",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 8px 20px rgba(30, 58, 138, 0.25)" }
      : { elevation: 4 }),
  },
  anchorChipText: { fontSize: 12, fontWeight: "700", color: "#475569" },
  anchorChipTextSelected: { color: "#ffffff" },
  sidebar: {
    width: 370,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 24,
  },
  sidebarRTL: {},
  sidebarSticky: {
    position: "sticky" as any,
    top: 12,
  },
  sectionCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e8ecf4",
    marginHorizontal: 20,
    marginBottom: 18,
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 12px 40px rgba(15,23,42,0.07)" }
      : {
          shadowColor: "#0f172a",
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.08,
          shadowRadius: 16,
          elevation: 5,
        }),
  },
  mobileBookingWrap: {
    marginHorizontal: 24,
    marginBottom: 16,
  },
  stickyBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 16,
    backgroundColor: "rgba(255,255,255,0.96)",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 -8px 32px rgba(15,23,42,0.08)", backdropFilter: "blur(12px)" as any }
      : { shadowColor: "#0f172a", shadowOffset: { width: 0, height: -6 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 12 }),
  },
  stickyBarRTL: { flexDirection: "row-reverse" },
  stickyPrice: { fontSize: 20, fontWeight: "700", color: "#1e40af" },
  stickyLabel: { fontSize: 11, fontWeight: "700", color: "#2563eb", textTransform: "uppercase", letterSpacing: 0.4 },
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
    bottom: 110,
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#1e3a8a",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 10px 28px rgba(30, 58, 138, 0.35)", cursor: "pointer" }
      : { elevation: 6 }),
  },
  scrollTopRTL: { right: undefined, left: 16 },
});
