/**
 * Room header: room name 36px primary, room type badge accent, star rating, review count link, share & wishlist top-right.
 */
import React from "react";

import {
  View,
  Text,
  Pressable,
  Share,
  I18nManager,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { colors, displayType, radius, shadows } from "@/components/ui/theme";
import { getPublicRoomTitle } from "@/utils/roomDisplay";

export interface RoomHeaderProps {
  roomTypeName: string;
  roomName?: string;
  buildingAddress?: string;
  rating?: number;
  reviewCount?: number;
  onWishlistPress?: () => void;
  isWishlisted?: boolean;
  hideActions?: boolean;
  onReviewCountPress?: () => void;
}

export function RoomHeader({
  roomTypeName,
  roomName,
  buildingAddress,
  rating = 0,
  reviewCount = 0,
  onWishlistPress,
  isWishlisted = false,
  hideActions = false,
  onReviewCountPress,
}: RoomHeaderProps) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;
  const isDesktop = width >= 1024;

  const displayName =
    roomName?.trim() ||
    getPublicRoomTitle({
      room_name: roomName,
      room_type_name: roomTypeName !== "—" ? roomTypeName : undefined,
      room_number: "",
    });

  const handleShare = async () => {
    try {
      await Share.share({
        message: `${displayName} – ${roomTypeName}`,
        title: "Stayline",
      });
    } catch {
      /* ignore: share cancelled or failed */
    }
  };

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <View style={[styles.topRow, isRTL && styles.topRowRTL]}>
        <View style={[styles.titleBlock, isRTL && styles.titleBlockRTL]}>
          <Text
            style={[styles.roomName, { fontSize: isDesktop ? displayType.title.fontSize : 28 }]}
            numberOfLines={2}
          >
            {displayName}
          </Text>
          <View style={[styles.badgeWrap, isRTL && styles.badgeWrapRTL]}>
            <View style={styles.badge}>
              <View style={styles.badgeGlow} />
              <Text style={styles.badgeText}>{roomTypeName}</Text>
            </View>
          </View>
          {buildingAddress ? (
            <Text style={styles.address} numberOfLines={2}>
              {buildingAddress}
            </Text>
          ) : null}
        </View>
        {!hideActions ? (
          <View style={[styles.actions, isRTL && styles.actionsRTL]}>
            <Pressable
              onPress={handleShare}
              style={styles.iconBtn}
              accessibilityLabel={t("common.share")}
            >
              <MaterialCommunityIcons name="share-variant" size={24} color={colors.primary} />
            </Pressable>
            {onWishlistPress ? (
              <Pressable
                onPress={onWishlistPress}
                style={styles.iconBtn}
                accessibilityLabel={t("rooms.wishlist")}
              >
                <MaterialCommunityIcons
                  name={isWishlisted ? "heart" : "heart-outline"}
                  size={24}
                  color={isWishlisted ? colors.accent : colors.gray500}
                />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      {(rating > 0 || reviewCount > 0) && (
        <View style={[styles.ratingRow, isRTL && styles.ratingRowRTL]}>
          {[1, 2, 3, 4, 5].map((i) => (
            <MaterialCommunityIcons
              key={i}
              name={i <= Math.round(rating) ? "star" : "star-outline"}
              size={20}
              color="#f59e0b"
              style={isRTL ? { marginLeft: 2 } : { marginRight: 2 }}
            />
          ))}
          <Text style={[styles.ratingText, isRTL && { marginRight: 6, marginLeft: 0 }]}>
            {rating > 0 ? rating.toFixed(1) : "—"}
          </Text>
          {reviewCount > 0 && (
            <Pressable onPress={onReviewCountPress}>
              <Text style={styles.reviewLink}>
                {t("rooms.review_count", { count: reviewCount })}
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 24, paddingVertical: 16 },
  wrapRTL: { writingDirection: "rtl" },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  topRowRTL: { flexDirection: "row-reverse" },
  titleBlock: { flex: 1, marginRight: 12 },
  titleBlockRTL: { marginRight: 0, marginLeft: 12 },
  roomName: {
    fontWeight: "800",
    lineHeight: 38,
    letterSpacing: -0.5,
    color: colors.primary,
  },
  address: {
    fontSize: 14,
    color: colors.gray600,
    marginTop: 6,
    lineHeight: 20,
  },
  badgeWrap: { marginTop: 8 },
  badgeWrapRTL: { flexDirection: "row-reverse" },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: "hidden",
  },
  badgeGlow: {
    position: "absolute",
    right: -16,
    top: -10,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  badgeText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  actions: { flexDirection: "row", gap: 8 },
  actionsRTL: { flexDirection: "row-reverse" },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.card,
    ...(Platform.OS === "web" ? { cursor: "pointer" } as object : {}),
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
  },
  ratingRowRTL: { flexDirection: "row-reverse" },
  ratingText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#111827",
    marginRight: 6,
  },
  reviewLink: {
    fontSize: 14,
    color: "#3b82f6",
    fontWeight: "500",
  },
});
