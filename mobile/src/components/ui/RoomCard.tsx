/**
 * RoomCard: image carousel, room number/type, price, availability badge, max guests, size, amenities, wishlist. Grid/list variants, RTL.
 */
import React, { useState } from "react";

import { View, Text, Image, Pressable, TouchableOpacity, ScrollView, useWindowDimensions, StyleSheet, I18nManager, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";


import type { Room } from "@/shared";
import { isAllowedExternalImageUrl, resolveRoomImageUrls } from "@/utils/mediaUrl";
import { formatCurrency } from "@/utils/currency";

import { Badge } from "./Badge";
import { colors, spacing, typography, radius, shadows } from "./theme";

const IMG_HEIGHT_LIST = 160;
const IMG_HEIGHT_GRID = 120;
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

export function RoomCard({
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
  const listCardWidth = Math.max(280, (screenWidth || 360) - spacing[8]);
  const width = isGrid && cardWidth != null ? cardWidth : listCardWidth;
  const defaultImgHeight = isGrid ? IMG_HEIGHT_GRID : IMG_HEIGHT_LIST;
  const imgHeight = imageHeightProp ?? defaultImgHeight;

  const placeholderUri = featuredPlaceholderUri ?? DEFAULT_ROOM_IMAGE;
  const images =
    Array.isArray(room.images) && room.images.length > 0
      ? resolveRoomImageUrls(room.images.map((im) => (typeof im === "string" ? im : im.image_url)))
      : [placeholderUri];
  const roomType =
    typeof room.room_type === "object" && room.room_type != null
      ? (room.room_type as { name?: string; type?: string }).name ??
        (room.room_type as { type?: string }).type ??
        "—"
      : room.room_type_name ?? `Type ${room.room_type}`;
  const displayPrice = room.price_per_night ?? room.websites_price_per_night ?? 0;
  const amenities = Array.isArray(room.amenities)
    ? (room.amenities as { id: number; name: string }[]).slice(0, 3)
    : [];
  const status = room.status ?? "available";
  const statusLabel = getStatusLabel(status, t);
  const statusVariant = getStatusVariant(status);
  const maxGuests = room.max_occupancy;
  const sizeSqft = (room as Room & { size_sqft?: number }).size_sqft;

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
        isGrid ? { width } : undefined,
        I18nManager.isRTL && styles.cardRTL,
        Platform.OS === "web" && styles.cardWeb,
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.95}
        onPress={handlePress}
        style={styles.cardPressArea}
        accessibilityRole="button"
        accessibilityLabel={`${t("ui.room")} ${room.room_number}, ${roomType}, ${formatCurrency(room.price_per_night ?? 0)} ${t("rooms.per_night")}`}
      >
      <View style={[styles.carouselWrap, { height: imgHeight }]}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => {
            const i = Math.round(e.nativeEvent.contentOffset.x / width);
            setImgIndex(i);
          }}
          style={styles.carousel}
        >
          {images.map((uri, i) => {
            const raw = typeof uri === "string" ? uri : String(uri);
            const src =
              brokenImages[i] || isProbablyNotImageUrl(raw) || !isAllowedExternalImageUrl(raw)
                ? placeholderUri
                : raw;
            return (
              <Image
                key={i}
                source={{ uri: src }}
                style={[styles.img, { width, height: imgHeight }]}
                resizeMode="cover"
                onError={() =>
                  setBrokenImages((prev) => (prev[i] ? prev : { ...prev, [i]: true }))
                }
              />
            );
          })}
        </ScrollView>
        <View style={[styles.roomTypeBadge, I18nManager.isRTL && styles.roomTypeBadgeRTL]}>
          <Text style={styles.roomTypeBadgeText}>{roomType}</Text>
        </View>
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
      <View style={styles.body}>
        <View style={[styles.row, I18nManager.isRTL && styles.rowRTL]}>
          <Text style={styles.roomNumber} numberOfLines={1}>
            {t("ui.room")} {room.room_number}
          </Text>
          <View style={styles.statusWrap}>
            <Badge variant={statusVariant} size="sm">
              {statusLabel}
            </Badge>
          </View>
        </View>
        {!isGrid && (
          <Text style={styles.roomType} numberOfLines={1}>
            {roomType}
          </Text>
        )}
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
            {amenities.map((a) => (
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
    marginBottom: spacing[4],
    maxWidth: "100%",
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardListSurface: {
    ...shadows.md,
  },
  cardGridSurface: {
    borderRadius: radius.xl,
    ...shadows.lg,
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
  body: {
    paddingHorizontal: spacing[5],
    paddingTop: spacing[5],
    paddingBottom: spacing[4],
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
    ...typography.lg,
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
  footerBar: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.gray50,
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[4],
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[4],
    flexWrap: "wrap",
  },
  footerRowRTL: {
    flexDirection: "row-reverse",
  },
  viewDetailsBtn: {
    flexShrink: 0,
    backgroundColor: colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: radius.lg,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 2px 10px rgba(30, 64, 175, 0.28)" }
      : { elevation: 3 }),
  },
  viewDetailsBtnText: {
    fontSize: 14,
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
    fontSize: 20,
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

export default RoomCard;
