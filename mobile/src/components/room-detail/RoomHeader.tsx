/**
 * Room header: room name 36px primary, room type badge accent, star rating, review count link, share & wishlist top-right.
 */
import React from "react";

import { View, Text, Pressable, Share, I18nManager, StyleSheet, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

export interface RoomHeaderProps {
  roomNumber: string;
  roomTypeName: string;
  roomName?: string;
  rating?: number;
  reviewCount?: number;
  onWishlistPress?: () => void;
  isWishlisted?: boolean;
  onReviewCountPress?: () => void;
}

export function RoomHeader({
  roomNumber,
  roomTypeName,
  roomName,
  rating = 0,
  reviewCount = 0,
  onWishlistPress,
  isWishlisted = false,
  onReviewCountPress,
}: RoomHeaderProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;

  const displayName = roomName || `${t("ui.room")} ${roomNumber}`;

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
          <Text style={styles.roomName} numberOfLines={2}>
            {displayName}
          </Text>
          <View style={[styles.badgeWrap, isRTL && styles.badgeWrapRTL]}>
            <View style={styles.badge}>
              <View style={styles.badgeGlow} />
              <Text style={styles.badgeText}>{roomTypeName}</Text>
            </View>
          </View>
        </View>
        <View style={[styles.actions, isRTL && styles.actionsRTL]}>
          <Pressable
            onPress={handleShare}
            style={styles.iconBtn}
            accessibilityLabel={t("common.share")}
          >
            <MaterialCommunityIcons name="share-variant" size={24} color="#1e40af" />
          </Pressable>
          {onWishlistPress && (
            <Pressable
              onPress={onWishlistPress}
              style={styles.iconBtn}
              accessibilityLabel={t("rooms.wishlist")}
            >
              <MaterialCommunityIcons
                name={isWishlisted ? "heart" : "heart-outline"}
                size={24}
                color={isWishlisted ? "#ec4899" : "#6b7280"}
              />
            </Pressable>
          )}
        </View>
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
    fontSize: 28,
    fontWeight: "800",
    color: "#1e40af",
  },
  badgeWrap: { marginTop: 8 },
  badgeWrapRTL: { flexDirection: "row-reverse" },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: "#ec4899",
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
    borderColor: "#dbeafe",
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer", boxShadow: "0 4px 10px rgba(0,0,0,0.06)" } : {}),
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
