/**
 * RoomCard: image carousel, room number/type, price, availability badge, max guests, size, amenities, wishlist. Grid/list variants, RTL.
 */
import React, { useState } from "react";
import { View, Text, Image, Pressable, ScrollView, Dimensions, StyleSheet, I18nManager } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, spacing, typography, radius, shadows } from "./theme";
import { Badge } from "./Badge";
import { Button } from "./Button";
import type { Room } from "@/shared";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const LIST_CARD_WIDTH = SCREEN_WIDTH - spacing[8];
const IMG_HEIGHT_LIST = 160;
const IMG_HEIGHT_GRID = 120;

export type RoomCardVariant = "list" | "grid";

export interface RoomCardProps {
  room: Room;
  variant?: RoomCardVariant;
  /** When grid, pass width from parent (e.g. (SCREEN_WIDTH - padding - gap) / 2) */
  cardWidth?: number;
  /** Override image height (e.g. 240 for featured section) */
  imageHeight?: number;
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
  onPress,
  onWishlistPress,
  isWishlisted = false,
}: RoomCardProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const [imgIndex, setImgIndex] = useState(0);
  const isGrid = variant === "grid";
  const width = isGrid && cardWidth != null ? cardWidth : LIST_CARD_WIDTH;
  const defaultImgHeight = isGrid ? IMG_HEIGHT_GRID : IMG_HEIGHT_LIST;
  const imgHeight = imageHeightProp ?? defaultImgHeight;

  const images = room.images?.length ? room.images : ["https://via.placeholder.com/400x240?text=Room"];
  const roomType = typeof room.room_type === "object" ? room.room_type.name : `Type ${room.room_type}`;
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
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.card,
        isGrid && styles.cardGrid,
        isGrid ? { width } : undefined,
        shadows.md,
        pressed && styles.pressed,
        I18nManager.isRTL && styles.cardRTL,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${t("ui.room")} ${room.room_number}, ${roomType}, ${room.price_per_night} ${t("rooms.per_night")}`}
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
          {images.map((uri, i) => (
            <Image
              key={i}
              source={{ uri: typeof uri === "string" ? uri : String(uri) }}
              style={[styles.img, { width, height: imgHeight }]}
              resizeMode="cover"
            />
          ))}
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
          <Badge variant={statusVariant} size="sm">
            {statusLabel}
          </Badge>
        </View>
        <Text style={styles.roomType} numberOfLines={1}>{roomType}</Text>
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
        <View style={[styles.footerRow, I18nManager.isRTL && styles.footerRowRTL]}>
          <Text style={styles.price}>
            ${room.price_per_night}<Text style={styles.perNight}>/{t("rooms.per_night")}</Text>
          </Text>
          <Button
            title={t("rooms.view_details")}
            onPress={handlePress}
            variant="primary"
            size="sm"
            accessibilityLabel={t("rooms.view_details")}
          />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    overflow: "hidden",
    marginBottom: spacing[4],
  },
  cardGrid: {
    marginHorizontal: spacing[1],
  },
  cardRTL: {
    writingDirection: "rtl",
  },
  pressed: {
    opacity: 0.95,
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
    top: spacing[2],
    left: spacing[2],
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: colors.accent,
    borderRadius: radius.sm,
  },
  roomTypeBadgeRTL: {
    left: undefined,
    right: spacing[2],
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
  body: {
    padding: spacing[4],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing[1],
  },
  rowRTL: {
    flexDirection: "row-reverse",
  },
  roomNumber: {
    ...typography.lg,
    fontWeight: "700",
    color: colors.gray900,
    flex: 1,
  },
  roomType: {
    ...typography.sm,
    color: colors.gray600,
    marginBottom: spacing[2],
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
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing[2],
    gap: spacing[2],
  },
  footerRowRTL: {
    flexDirection: "row-reverse",
  },
  price: {
    ...typography.base,
    fontWeight: "700",
    color: colors.primary,
  },
  perNight: {
    fontWeight: "500",
    fontSize: typography.sm.fontSize,
    color: colors.gray600,
  },
});

export default RoomCard;
