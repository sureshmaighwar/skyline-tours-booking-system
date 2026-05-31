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
import { addDays, startOfDay } from "date-fns";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { GuestAppShell } from "@/components/layout/GuestAppShell";
import { GuestSurface } from "@/components/guest";
import { RoomDetailLayout } from "@/components/room-detail/RoomDetailLayout";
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
import { FadeInView, FadeInViewDelayed, SlideDownView, SlideUpViewDelayed } from "@/components/ui";
import { colors, surfaces } from "@/components/ui/theme";
import { useRoomBookingState } from "@/hooks/useRoomBookingState";
import { useRoomDetailData } from "@/hooks/useRoomDetailData";
import type { RoomDetail } from "@/services/rooms.service";
import type { Room } from "@/shared";
import { formatCurrency } from "@/utils/currency";
import { toYmdLocal } from "@/utils/dateYmd";
import { getErrorMessage } from "@/utils/errorHandler";
import { getPublicRoomTitle, getPublicRoomTypeLabel } from "@/utils/roomDisplay";

const EMPTY_IMAGES: string[] = [];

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

  const [activeAnchor, setActiveAnchor] = useState("overview");
  const [scrollY, setScrollY] = useState(0);
  const [wishlisted, setWishlisted] = useState(false);
  const [showRelated, setShowRelated] = useState(false);
  useEffect(() => {
    if (Platform.OS === "android" && (UIManager as any).setLayoutAnimationEnabledExperimental) {
      (UIManager as any).setLayoutAnimationEnabledExperimental(true);
    }
    const frame = requestAnimationFrame(() => setShowRelated(true));
    return () => {
      cancelAnimationFrame(frame);
      if (scrollRafRef.current != null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const roomId = id ?? "";
  const isDesktop = width >= 1024;

  const {
    roomIdOk,
    room,
    galleryImages,
    availabilityDays,
    availabilityCalendarUnknown,
    reviewsList,
    relatedRooms,
    hasNextReviewsPage,
    fetchNextReviewsPage,
    isFetchingNextReviews,
    isLoading,
    isError,
    error,
    isRefetching,
    refetch,
    onRefresh,
  } = useRoomDetailData(roomId);

  const {
    checkIn,
    checkOut,
    setCheckIn,
    setCheckOut,
    adults,
    children,
    setAdults,
    setChildren,
    showBreakdown,
    setShowBreakdown,
    mobileBookingExpanded,
    setMobileBookingExpanded,
  } = useRoomBookingState({
    minStayNights: room?.min_stay_nights,
    enabled: roomIdOk,
  });

  const checkInStr = toYmdLocal(checkIn);
  const checkOutStr = toYmdLocal(checkOut);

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
    setScrollY(y);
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

  const shellCrumbs = useMemo(
    () => [
      { label: t("rooms.breadcrumb_home"), href: "/(tabs)" },
      { label: t("rooms.breadcrumb_rooms"), href: "/(tabs)/rooms" },
      { label: getPublicRoomTitle(room ?? {}) || t("rooms.title") },
    ],
    [room, t]
  );

  const shellRefreshControl = (
    <RefreshControl refreshing={isRefetching} onRefresh={onRefresh} tintColor={colors.primary} />
  );

  const shellWrap = (body: React.ReactNode) => (
    <GuestAppShell
      scrollMode="shell"
      footerVariant="full"
      fullBleed
      showBack
      backHref="/(tabs)/rooms"
      breadcrumbs={shellCrumbs}
      contentStyle={styles.shellBody}
      scrollRef={scrollRef}
      onScroll={handleScroll}
      refreshControl={shellRefreshControl}
    >
      {body}
    </GuestAppShell>
  );

  if (!roomId) {
    return shellWrap(
      <View style={styles.centered}>
        <Text style={styles.errorText}>{t("errors.not_found")}</Text>
      </View>
    );
  }

  if (!roomIdOk) {
    return <Redirect href="/(tabs)/rooms" />;
  }

  if (isError && !room) {
    return shellWrap(
      <View style={[styles.centered, styles.centeredPad]}>
        <Text style={styles.errorTextCenter}>{getErrorMessage(error)}</Text>
        <Pressable onPress={() => refetch()} style={styles.retryBtn}>
          <Text style={styles.retryBtnText}>{t("common.retry")}</Text>
        </Pressable>
      </View>
    );
  }

  if (isLoading && !room) {
    return shellWrap(
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>{t("common.loading")}</Text>
      </View>
    );
  }

  const detail = room as RoomDetail | undefined;
  const roomTypeName = getPublicRoomTypeLabel(detail ?? {}) || "—";
  const roomName = getPublicRoomTitle(detail ?? {});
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
  const priceNum = parseFloat(String(detail?.price_per_night ?? "0")) || 0;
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

  const sectionCard = (children: React.ReactNode, style?: object) => (
    <GuestSurface style={[styles.sectionSurface, style]} noPadding>
      {children}
    </GuestSurface>
  );

  const mainContent = (
    <>
      <FadeInView>
        <View style={styles.heroShell}>
          <View style={styles.heroAccent} pointerEvents="none" />
          <ImageGallery
            images={galleryImages.length ? galleryImages : EMPTY_IMAGES}
            roomNumber={roomName}
            onWishlistPress={() => setWishlisted((w) => !w)}
            isWishlisted={wishlisted}
          />
        </View>
      </FadeInView>
      <View style={styles.content}>
        {!isDesktop ? (
          <View style={styles.overlapCard}>
            <Text style={styles.overlapType}>{roomTypeName}</Text>
            <Text style={styles.overlapTitle} numberOfLines={2}>
              {roomName}
            </Text>
            {buildingAddress ? (
              <Text style={styles.overlapAddress} numberOfLines={2}>
                {buildingAddress}
              </Text>
            ) : null}
            <Text style={styles.overlapPrice}>
              {formatCurrency(priceNum)} <Text style={styles.overlapPerNight}>{t("rooms.per_night")}</Text>
            </Text>
          </View>
        ) : null}
        <SlideDownView>
          <RoomHeader
            roomTypeName={roomTypeName}
            roomName={roomName}
            buildingAddress={buildingAddress}
            rating={detail?.rating}
            reviewCount={detail?.review_count}
            hideActions
            onReviewCountPress={() => scrollToSection("reviews")}
          />
        </SlideDownView>
        <FadeInViewDelayed delayMs={80}>
          <GuestSurface style={styles.anchorSurface} padding={3}>
          <View style={[styles.anchorRow, isRTL && styles.anchorRowRTL]}>
            {[
              { key: "overview", label: t("room_detail.overview") },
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
          </GuestSurface>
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
        {!isDesktop && (
          <View style={styles.mobileBookingWrap}>
            <Pressable
              onPress={() => setMobileBookingExpanded((v) => !v)}
              style={[styles.mobileBookingHeader, isRTL && styles.stickyBarRTL]}
              accessibilityRole="button"
              accessibilityState={{ expanded: mobileBookingExpanded }}
              accessibilityLabel={t("room_detail.book_this_room")}
            >
              <Text style={styles.mobileBookingTitle}>{t("room_detail.book_this_room")}</Text>
              <MaterialCommunityIcons
                name={mobileBookingExpanded ? "chevron-up" : "chevron-down"}
                size={24}
                color={colors.primary}
              />
            </Pressable>
            {mobileBookingExpanded ? bookingCard : null}
          </View>
        )}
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
                  const a = startOfDay(ci);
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
        {showRelated ? (
          <SlideUpViewDelayed delayMs={480}>
            {sectionCard(
              <RelatedRoomsSection
                rooms={relatedRooms}
                onRoomPress={handleRelatedPress}
                onViewAllPress={() => router.push("/(tabs)/rooms")}
              />
            )}
          </SlideUpViewDelayed>
        ) : null}
      </View>
    </>
  );

  return shellWrap(
    <RoomDetailLayout
      isDesktop={isDesktop}
      isRTL={isRTL}
      mainContent={mainContent}
      bookingCard={bookingCard}
      onScrollToTop={scrollToTop}
      showScrollTop={scrollY > 200}
    />
  );
}

const styles = StyleSheet.create({
  shellBody: { width: "100%", paddingHorizontal: 0 },
  container: { flex: 1, backgroundColor: surfaces.page },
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
  overlapCard: {
    marginTop: -28,
    marginHorizontal: 20,
    marginBottom: 16,
    padding: 20,
    borderRadius: 20,
    backgroundColor: surfaces.card,
    borderWidth: 1,
    borderColor: colors.border,
    zIndex: 2,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 20px 50px rgba(15,23,42,0.12)" }
      : { elevation: 8 }),
  },
  overlapType: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.accent,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  overlapTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  overlapAddress: { fontSize: 14, color: colors.gray600, marginBottom: 10 },
  overlapPrice: { fontSize: 24, fontWeight: "800", color: colors.gray900 },
  overlapPerNight: { fontSize: 14, fontWeight: "600", color: colors.gray600 },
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
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
    minHeight: 44,
  },
  anchorChipActive: {
    opacity: 0.85,
  },
  anchorChipSelected: {
    borderBottomColor: colors.primary,
  },
  anchorChipText: { fontSize: 13, fontWeight: "600", color: colors.gray600 },
  anchorChipTextSelected: { color: colors.primary, fontWeight: "800" },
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
  sectionSurface: {
    marginHorizontal: 20,
    marginBottom: 18,
    overflow: "hidden",
  },
  anchorSurface: {
    marginHorizontal: 20,
    marginBottom: 12,
  },
  mobileBookingWrap: {
    marginHorizontal: 24,
    marginBottom: 16,
  },
  mobileBookingHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: surfaces.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8,
    minHeight: 48,
  },
  mobileBookingTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.primary,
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
  stickyPrice: { fontSize: 20, fontWeight: "700", color: colors.primary },
  stickyLabel: { fontSize: 11, fontWeight: "700", color: "#2563eb", textTransform: "uppercase", letterSpacing: 0.4 },
  stickyPerNight: { fontSize: 12, color: "#6b7280" },
  stickyBtn: {
    backgroundColor: colors.primary,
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
