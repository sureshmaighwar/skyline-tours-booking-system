/**
 * RoomCard: image carousel, room number/type, price, availability badge, max guests, size, amenities, wishlist. Grid/list variants, RTL.
 */
import React, { useState } from "react";

import { View, Text, Image, Pressable, TouchableOpacity, ScrollView, useWindowDimensions, StyleSheet, I18nManager, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";


import type { Room } from "@/shared";
import {
  isAllowedExternalImageUrl,
  resolveRoomImageUrls,
  thumbnailImageUrl,
} from "@/utils/mediaUrl";
import { formatCurrency } from "@/utils/currency";
import {
  getPublicRoomAccessibilityLabel,
  getPublicRoomTitle,
  getPublicRoomTypeLabel,
} from "@/utils/roomDisplay";

import { AmenityPillRow } from "@/components/guest";

import { Badge } from "./Badge";
import { colors, spacing, typography, radius, shadows } from "./theme";

const IMG_HEIGHT_LIST = 140;
const IMG_HEIGHT_LIST_STACKED = 150;
const IMG_WIDTH_LIST_DESKTOP = 220;
const IMG_HEIGHT_GRID = 168;
const MAX_AMENITY_ICONS = 5;
const LIST_STACK_BREAKPOINT = 768;
const DEFAULT_ROOM_IMAGE =
  "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=1200&q=80";

export type RoomCardVariant = "list" | "grid";

export interface RoomCardProps {
  room: Room;
  variant?: RoomCardVariant;
  /** When grid, pass width from parent (e.g. (SCREEN_WIDTH - padding - gap) / 2) */
  cardWidth?: number;
  /** Override image height (e.g. 240 for featured section) */
  imageHeight?: number;
  /** Stronger placeholder when API returns no images (e.g. featured section). */
  featuredPlaceholderUri?: string;
  onPress?: () => void;
  onWishlistPress?: (room: Room) => void;
  isWishlisted?: boolean;
}

const amenityIcons: Record<string, string> = {
  wifi: "📶",
  tv: "📺",
  ac: "❄️",
  bath: "🛁",
  coffee: "☕",
  default: "✨",
};

function getAmenityIcon(name: string): string {
  const key = String(name).toLowerCase();
  return amenityIcons[key] ?? amenityIcons.default;
}

/** Skip URLs that are almost never direct images (HTML/CSV/admin exports showing as “broken” photos). */
function isProbablyNotImageUrl(uri: string): boolean {
  const u = uri.trim().toLowerCase();
  if (!u.startsWith("http")) return true;
  if (/\.(pdf|csv|xlsx?|html?|docx?)(\?|$)/i.test(u)) return true;
  if (u.includes("format=csv") || u.includes("text/csv")) return true;
  if (/\/export\//i.test(u) && !/\.(png|jpe?g|webp|gif)(\?|$)/i.test(u)) return true;
  return false;
}

function getStatusVariant(status: string): "success" | "warning" | "error" {
  const s = status.toLowerCase();
  if (s === "available") return "success";
  if (s === "limited") return "warning";
  return "error";
}

function getStatusLabel(status: string, t: (k: string) => string): string {
  const s = status.toLowerCase();
  if (s === "available") return t("rooms.available");
  if (s === "limited") return t("rooms.limited");
  return t("rooms.booked");
}

function RoomCardInner({
  room,
  variant = "list",
  cardWidth,
  imageHeight: imageHeightProp,
  featuredPlaceholderUri,
  onPress,
  onWishlistPress,
  isWishlisted = false,
}: RoomCardProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const { width: screenWidth } = useWindowDimensions();
  const [imgIndex, setImgIndex] = useState(0);
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const isGrid = variant === "grid";
  const isList = !isGrid;
  const listStacked = isList && (screenWidth || 360) < LIST_STACK_BREAKPOINT;
  const listHorizontal = isList && !listStacked;
  const width = isGrid && cardWidth != null ? cardWidth : undefined;
  const imgWidth = isGrid
    ? (width ?? screenWidth - spacing[8])
    : listStacked
      ? Math.max(280, screenWidth - spacing[8] * 2)
      : IMG_WIDTH_LIST_DESKTOP;
  const defaultImgHeight = isGrid
    ? IMG_HEIGHT_GRID
    : listStacked
      ? IMG_HEIGHT_LIST_STACKED
      : IMG_HEIGHT_LIST;
  const imgHeight = imageHeightProp ?? defaultImgHeight;

  const placeholderUri = featuredPlaceholderUri ?? DEFAULT_ROOM_IMAGE;
  const images =
    Array.isArray(room.images) && room.images.length > 0
      ? resolveRoomImageUrls(room.images.map((im) => (typeof im === "string" ? im : im.image_url)))
      : [placeholderUri];
  const roomType = getPublicRoomTypeLabel(room);
  const publicTitle = getPublicRoomTitle(room);
  const showTypeSubtitle = !isGrid && roomType && roomType.toLowerCase() !== publicTitle.toLowerCase();
  const displayPrice = room.price_per_night ?? room.websites_price_per_night ?? 0;
  const amenities = Array.isArray(room.amenities)
    ? (room.amenities as { id: number; name: string }[])
    : [];
  const status = room.status ?? "available";
  const statusLabel = getStatusLabel(status, t);
  const statusVariant = getStatusVariant(status);
  const maxGuests = room.max_occupancy;
  const sizeSqft = (room as Room & { size_sqft?: number }).size_sqft;
  const metaParts: string[] = [];
  if (roomType) metaParts.push(roomType);
  if (maxGuests != null) metaParts.push(`${maxGuests} ${t("rooms.max_guests")}`);
  if (sizeSqft != null) metaParts.push(`${sizeSqft} ${t("rooms.size")}`);
  const metaLine = metaParts.join(" · ");

  const handlePress = () => {
    if (onPress) onPress();
    else router.push(`/(rooms)/${room.id}`);
  };

  const handleWishlist = (e: any) => {
    e?.stopPropagation?.();
    onWishlistPress?.(room);
  };

  return (
    <View
      style={[
        styles.card,
        isGrid ? styles.cardGridSurface : styles.cardListSurface,
        isGrid && styles.cardGrid,
        listHorizontal && styles.cardListRow,
        listStacked && styles.cardListStacked,
        listHorizontal && styles.cardListRowCompact,
        isGrid && width != null ? { width } : styles.cardListFullWidth,
        I18nManager.isRTL && styles.cardRTL,
        Platform.OS === "web" && styles.cardWeb,
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.95}
        onPress={handlePress}
        style={[
          styles.cardPressArea,
          listHorizontal && styles.cardPressAreaList,
          listStacked && styles.cardPressAreaStacked,
        ]}
        accessibilityRole="button"
        accessibilityLabel={getPublicRoomAccessibilityLabel(
          room,
          formatCurrency(room.price_per_night ?? 0),
          t
        )}
      >
      <View
        style={[
          styles.carouselWrap,
          { height: imgHeight, width: isList ? imgWidth : width },
          isList && styles.carouselList,
        ]}
      >
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => {
            const i = Math.round(e.nativeEvent.contentOffset.x / imgWidth);
            setImgIndex(i);
          }}
          style={styles.carousel}
        >
          {images.map((uri, i) => {
            const raw = typeof uri === "string" ? uri : String(uri);
            const resolved =
              brokenImages[i] || isProbablyNotImageUrl(raw) || !isAllowedExternalImageUrl(raw)
                ? placeholderUri
                : thumbnailImageUrl(raw, 640, 75);
            return (
              <Image
                key={i}
                source={{ uri: resolved }}
                style={[styles.img, { width: imgWidth, height: imgHeight }]}
                resizeMode="cover"
                onError={() =>
                  setBrokenImages((prev) => (prev[i] ? prev : { ...prev, [i]: true }))
                }
              />
            );
          })}
        </ScrollView>
        {roomType ? (
          <View style={[styles.roomTypeBadge, I18nManager.isRTL && styles.roomTypeBadgeRTL]}>
            <Text style={styles.roomTypeBadgeText}>{roomType}</Text>
          </View>
        ) : null}
        {images.length > 1 && (
          <View style={[styles.imageCountBadge, I18nManager.isRTL && styles.imageCountBadgeRTL]}>
            <Text style={styles.imageCountBadgeText}>
              {imgIndex + 1}/{images.length}
            </Text>
          </View>
        )}
        <View style={[styles.dots, { top: imgHeight - 16 }]}>
          {images.map((_, i) => (
            <View key={i} style={[styles.dot, i === imgIndex && styles.dotActive]} />
          ))}
        </View>
        {onWishlistPress && (
          <Pressable
            onPress={handleWishlist}
            style={[styles.wishlistBtn, I18nManager.isRTL && styles.wishlistBtnRTL]}
            accessibilityLabel={t("rooms.wishlist")}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons
              name={isWishlisted ? "heart" : "heart-outline"}
              size={22}
              color={isWishlisted ? colors.accent : colors.gray600}
            />
          </Pressable>
        )}
      </View>
      <View style={[styles.body, listHorizontal && styles.bodyList, listStacked && styles.bodyStacked]}>
        <View style={[styles.row, I18nManager.isRTL && styles.rowRTL]}>
          <Text style={styles.roomNumber} numberOfLines={2}>
            {publicTitle}
          </Text>
          <View style={styles.statusWrap}>
            <Badge variant={statusVariant} size="sm">
              {statusLabel}
            </Badge>
          </View>
        </View>
        {showTypeSubtitle ? (
          <Text style={styles.roomType} numberOfLines={1}>
            {roomType}
          </Text>
        ) : null}
        {(maxGuests != null || sizeSqft != null) && (
          <View style={[styles.specs, I18nManager.isRTL && styles.specsRTL]}>
            {maxGuests != null && (
              <View style={styles.specRow}>
                <MaterialCommunityIcons name="account-group-outline" size={14} color={colors.gray600} />
                <Text style={styles.specText}>{maxGuests} {t("rooms.max_guests")}</Text>
              </View>
            )}
            {sizeSqft != null && (
              <View style={[styles.specRow, I18nManager.isRTL && styles.specRowRTL]}>
                <MaterialCommunityIcons name="ruler-square" size={14} color={colors.gray600} />
                <Text style={styles.specText}>{sizeSqft} {t("rooms.size")}</Text>
              </View>
            )}
          </View>
        )}
        {amenities.length > 0 && (
          <View style={[styles.amenities, I18nManager.isRTL && styles.amenitiesRTL]}>
            {amenities.slice(0, MAX_AMENITY_ICONS).map((a) => (
              <Text key={a.id} style={styles.amenityIcon}>
                {getAmenityIcon(a.name)}
              </Text>
            ))}
          </View>
        )}
      </View>
      </TouchableOpacity>
      <View style={styles.footerBar}>
        <View style={[styles.footerRow, I18nManager.isRTL && styles.footerRowRTL]}>
          <View style={styles.priceBlock}>
            <Text style={styles.priceAmount} numberOfLines={1}>
              {formatCurrency(displayPrice)}
            </Text>
            <Text style={styles.perNightLabel} numberOfLines={1}>
              {t("rooms.per_night")}
            </Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handlePress}
            style={styles.viewDetailsBtn}
            accessibilityRole="link"
            accessibilityLabel={t("rooms.view_details")}
          >
            <Text style={styles.viewDetailsBtnText}>{t("rooms.view_details")}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    overflow: "hidden",
    marginBottom: spacing[3],
    maxWidth: "100%",
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardListSurface: {
    ...shadows.card,
  },
  cardListFullWidth: {
    width: "100%",
    alignSelf: "stretch",
  },
  cardListRow: {
    flexDirection: "row",
    maxWidth: "100%",
  },
  cardListRowCompact: {
    maxHeight: 160,
  },
  cardListStacked: {
    flexDirection: "column",
    maxWidth: "100%",
  },
  cardGridSurface: {
    borderRadius: radius.xl,
    ...shadows.card,
    ...(Platform.OS === "web"
      ? {
          boxShadow:
            "0 1px 2px rgba(15, 23, 42, 0.04), 0 10px 28px -8px rgba(30, 64, 175, 0.14), 0 4px 8px -4px rgba(15, 23, 42, 0.06)",
        }
      : {}),
  },
  cardWeb: {
    maxWidth: "100%",
  },
  cardGrid: {
    marginHorizontal: 0,
  },
  cardRTL: {
    writingDirection: "rtl",
  },
  carouselWrap: {
    position: "relative",
  },
  imageScrim: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "45%",
    backgroundColor: "transparent",
    ...(Platform.OS === "web"
      ? {
          backgroundImage: "linear-gradient(to top, rgba(15,23,42,0.35), transparent)",
        }
      : {}),
    zIndex: 1,
  },
  carouselStacked: {
    width: "100%",
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  carousel: {
    height: "100%",
  },
  img: {
    height: "100%",
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    position: "absolute",
    left: 0,
    right: 0,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  dotActive: {
    backgroundColor: colors.white,
  },
  roomTypeBadge: {
    position: "absolute",
    top: spacing[3],
    left: spacing[3],
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: "rgba(30, 64, 175, 0.92)",
    borderRadius: radius.md,
  },
  roomTypeBadgeRTL: {
    left: undefined,
    right: spacing[3],
  },
  roomTypeBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.white,
  },
  imageCountBadge: {
    position: "absolute",
    bottom: spacing[2] + 8,
    right: spacing[2],
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: radius.sm,
  },
  imageCountBadgeRTL: {
    right: undefined,
    left: spacing[2],
  },
  imageCountBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.white,
  },
  wishlistBtn: {
    position: "absolute",
    top: spacing[2],
    right: spacing[2],
    padding: spacing[2],
    backgroundColor: "rgba(255,255,255,0.9)",
    borderRadius: radius.full,
  },
  wishlistBtnRTL: {
    right: undefined,
    left: spacing[2],
  },
  cardPressArea: {
    flex: 1,
  },
  cardPressAreaList: {
    flexDirection: "row",
    flex: 1,
  },
  cardPressAreaStacked: {
    flexDirection: "column",
  },
  carouselList: {
    flexShrink: 0,
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
  },
  body: {
    paddingHorizontal: spacing[3],
    paddingTop: spacing[3],
    paddingBottom: spacing[2],
  },
  bodyList: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  bodyStacked: {
    paddingTop: spacing[3],
  },
  footerBar: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[3],
    backgroundColor: colors.gray50,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[3],
  },
  footerRowRTL: {
    flexDirection: "row-reverse",
  },
  metaLine: {
    ...typography.sm,
    color: colors.gray600,
    marginBottom: spacing[3],
    fontWeight: "500",
  },
  amenityRow: {
    marginBottom: spacing[4],
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[3],
    marginTop: spacing[1],
  },
  priceRowRTL: {
    flexDirection: "row-reverse",
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing[3],
    marginBottom: spacing[2],
  },
  statusWrap: {
    flexShrink: 0,
    paddingTop: 2,
  },
  rowRTL: {
    flexDirection: "row-reverse",
  },
  roomNumber: {
    ...typography.base,
    fontWeight: "700",
    color: colors.gray900,
    flex: 1,
    minWidth: 0,
  },
  roomType: {
    ...typography.sm,
    color: colors.gray600,
    marginBottom: spacing[3],
  },
  specs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[3],
    marginBottom: spacing[2],
  },
  specsRTL: {
    flexDirection: "row-reverse",
  },
  specRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[1],
  },
  specRowRTL: {
    flexDirection: "row-reverse",
  },
  specText: {
    ...typography.xs,
    color: colors.gray600,
  },
  amenities: {
    flexDirection: "row",
    marginBottom: spacing[2],
    gap: spacing[2],
  },
  amenitiesRTL: {
    flexDirection: "row-reverse",
  },
  amenityIcon: {
    fontSize: 16,
  },
  viewDetailsBtn: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    minHeight: 40,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 2px 10px rgba(30, 64, 175, 0.28)" }
      : { elevation: 3 }),
  },
  viewDetailsBtnPressed: {
    opacity: 0.92,
  },
  viewDetailsBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.white,
    letterSpacing: 0.2,
  },
  priceBlock: {
    flexShrink: 1,
    minWidth: 0,
    gap: 2,
  },
  priceAmount: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: -0.3,
  },
  perNightLabel: {
    ...typography.xs,
    color: colors.gray600,
    fontWeight: "600",
  },
});

export const RoomCard = React.memo(RoomCardInner);
export default RoomCard;
