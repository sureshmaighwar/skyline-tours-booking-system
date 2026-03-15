/**
 * Reviews: title 24px, overall rating 48px, breakdown bars, review cards, load more, write review.
 */
import React, { useMemo } from "react";
import { View, Text, Pressable, I18nManager, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Review } from "@/services/rooms.service";

const BREAKDOWN_KEYS: (keyof Review)[] = [
  "cleanliness",
  "accuracy",
  "communication",
  "location",
  "check_in",
  "value",
];

export interface ReviewsSectionProps {
  rating?: number;
  reviewCount?: number;
  reviews: Review[];
  onLoadMore?: () => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onWriteReview?: () => void;
}

function avg(arr: (number | undefined)[]): number {
  const valid = arr.filter((x): x is number => typeof x === "number");
  if (valid.length === 0) return 0;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

export function ReviewsSection({
  rating = 0,
  reviewCount = 0,
  reviews,
  onLoadMore,
  hasMore,
  isLoadingMore = false,
  onWriteReview,
}: ReviewsSectionProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;

  const breakdown = useMemo(() => {
    const out: Record<string, number> = {};
    BREAKDOWN_KEYS.forEach((key) => {
      const values = reviews.map((r) => r[key]).filter((x): x is number => typeof x === "number");
      out[key] = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    });
    return out;
  }, [reviews]);

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <Text style={styles.title}>{t("room_detail.guest_reviews")}</Text>

      {rating > 0 && (
        <View style={[styles.ratingBlock, isRTL && styles.ratingBlockRTL]}>
          <Text style={styles.ratingNumber}>{rating.toFixed(1)}</Text>
          <View style={styles.ratingMeta}>
            {[1, 2, 3, 4, 5].map((i) => (
              <MaterialCommunityIcons
                key={i}
                name={i <= Math.round(rating) ? "star" : "star-outline"}
                size={22}
                color="#f59e0b"
                style={isRTL ? { marginLeft: 2 } : { marginRight: 2 }}
              />
            ))}
            <Text style={styles.reviewCountText}>
              {reviewCount > 0 ? t("rooms.review_count", { count: reviewCount }) : t("rooms.reviews")}
            </Text>
          </View>
        </View>
      )}

      {reviews.length > 0 && Object.keys(breakdown).some((k) => breakdown[k] > 0) && (
        <View style={styles.breakdown}>
          {BREAKDOWN_KEYS.map((key) => {
            const value = breakdown[key] ?? 0;
            if (value <= 0) return null;
            const label = t(`reviews.${key}`);
            return (
              <View key={key} style={[styles.breakdownRow, isRTL && styles.breakdownRowRTL]}>
                <Text style={styles.breakdownLabel}>{label}</Text>
                <View style={styles.barBg}>
                  <View style={[styles.barFill, { width: `${(value / 5) * 100}%` }]} />
                </View>
                <Text style={styles.breakdownValue}>{value.toFixed(1)}</Text>
              </View>
            );
          })}
        </View>
      )}

      {reviews.map((r) => (
        <View key={r.id} style={styles.card}>
          <View style={[styles.cardHeader, isRTL && styles.cardHeaderRTL]}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{r.user_name?.[0] ?? "?"}</Text>
            </View>
            <View style={[styles.cardMeta, isRTL && styles.cardMetaRTL]}>
              <Text style={styles.userName}>{r.user_name}</Text>
              <View style={[styles.cardStars, isRTL && styles.cardStarsRTL]}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <MaterialCommunityIcons
                    key={i}
                    name={i <= (r.rating ?? 0) ? "star" : "star-outline"}
                    size={14}
                    color="#f59e0b"
                  />
                ))}
                <Text style={styles.dateText}>
                  {r.created_at ? new Date(r.created_at).toLocaleDateString() : ""}
                </Text>
              </View>
            </View>
          </View>
          <Text style={styles.comment}>{r.comment}</Text>
        </View>
      ))}

      {hasMore && onLoadMore && (
        <Pressable
          onPress={onLoadMore}
          disabled={isLoadingMore}
          style={styles.loadMore}
        >
          <Text style={styles.loadMoreText}>
            {isLoadingMore ? t("common.loading") : t("common.load_more")}
          </Text>
        </Pressable>
      )}

      {onWriteReview && (
        <Pressable onPress={onWriteReview} style={styles.writeReview}>
          <Text style={styles.writeReviewText}>{t("reviews.write_review")}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 24, paddingVertical: 24, paddingBottom: 32 },
  wrapRTL: { writingDirection: "rtl" },
  title: { fontSize: 24, fontWeight: "700", color: "#111827", marginBottom: 16 },
  ratingBlock: { flexDirection: "row", alignItems: "center", marginBottom: 20 },
  ratingBlockRTL: { flexDirection: "row-reverse" },
  ratingNumber: { fontSize: 48, fontWeight: "700", color: "#1e40af", marginRight: 16 },
  ratingMeta: { flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  reviewCountText: { fontSize: 14, color: "#6b7280", marginLeft: 8 },
  breakdown: { marginBottom: 20 },
  breakdownRow: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  breakdownRowRTL: { flexDirection: "row-reverse" },
  breakdownLabel: { fontSize: 13, color: "#374151", width: 100 },
  barBg: { flex: 1, height: 8, backgroundColor: "#e5e7eb", borderRadius: 4, overflow: "hidden", marginHorizontal: 8 },
  barFill: { height: "100%", backgroundColor: "#1e40af", borderRadius: 4 },
  breakdownValue: { fontSize: 13, fontWeight: "600", color: "#111827", width: 28 },
  card: { backgroundColor: "#f9fafb", borderRadius: 12, padding: 16, marginBottom: 12 },
  cardHeader: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  cardHeaderRTL: { flexDirection: "row-reverse" },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(30, 64, 175, 0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 18, fontWeight: "700", color: "#1e40af" },
  cardMeta: { flex: 1, marginLeft: 12 },
  cardMetaRTL: { marginLeft: 0, marginRight: 12 },
  userName: { fontSize: 16, fontWeight: "600", color: "#111827" },
  cardStars: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  cardStarsRTL: { flexDirection: "row-reverse" },
  dateText: { fontSize: 12, color: "#6b7280", marginLeft: 8 },
  comment: { fontSize: 14, color: "#6b7280", lineHeight: 20 },
  loadMore: { marginTop: 12 },
  loadMoreText: { fontSize: 14, fontWeight: "600", color: "#3b82f6" },
  writeReview: { marginTop: 16 },
  writeReviewText: { fontSize: 14, fontWeight: "600", color: "#1e40af" },
});
