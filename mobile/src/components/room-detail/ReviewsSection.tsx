/**
 * Reviews: overall score, breakdown bars, rating filter chips, load more, mobile collapse.
 */
import React, { useMemo, useState } from "react";

import { View, Text, Pressable, I18nManager, StyleSheet, useWindowDimensions, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { colors } from "@/components/ui/theme";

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
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const [isExpanded, setIsExpanded] = useState(true);
  const [filterRating, setFilterRating] = useState<number | null>(null);

  const breakdown = useMemo(() => {
    const out: Record<string, number> = {};
    BREAKDOWN_KEYS.forEach((key) => {
      const values = reviews.map((r) => r[key]).filter((x): x is number => typeof x === "number");
      out[key] = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    });
    return out;
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    if (!filterRating) return reviews;
    return reviews.filter((r) => Math.round(r.rating ?? 0) === filterRating);
  }, [reviews, filterRating]);

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <Pressable
        onPress={() => isMobile && setIsExpanded((v) => !v)}
        style={[styles.headerRow, isRTL && styles.headerRowRTL]}
      >
        <Text style={styles.title}>{t("room_detail.guest_reviews")}</Text>
        {isMobile && (
          <MaterialCommunityIcons
            name={isExpanded ? "chevron-up" : "chevron-down"}
            size={22}
            color={colors.primary}
          />
        )}
      </Pressable>

      {(!isMobile || isExpanded) && (
        <>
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

          <View style={[styles.filterRow, isRTL && styles.filterRowRTL]}>
            {[5, 4, 3, 2, 1].map((r) => {
              const active = filterRating === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => setFilterRating((prev) => (prev === r ? null : r))}
                  style={({ hovered, pressed }) => [
                    styles.filterChip,
                    active && styles.filterChipActive,
                    (pressed || (Platform.OS === "web" && hovered)) && styles.filterChipHover,
                  ]}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>{r}★</Text>
                </Pressable>
              );
            })}
            {filterRating && (
              <Pressable onPress={() => setFilterRating(null)} style={styles.clearFilterBtn}>
                <Text style={styles.clearFilterText}>{t("common.clear")}</Text>
              </Pressable>
            )}
          </View>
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

          {filteredReviews.map((r) => (
            <Pressable
              key={r.id}
              style={({ hovered, pressed }) => [
                styles.card,
                (pressed || (Platform.OS === "web" && hovered)) && styles.cardHover,
              ]}
            >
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
            </Pressable>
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
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 24, paddingVertical: 24, paddingBottom: 32 },
  wrapRTL: { writingDirection: "rtl" },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  headerRowRTL: { flexDirection: "row-reverse" },
  title: { fontSize: 24, fontWeight: "700", color: "#111827" },
  ratingBlock: { flexDirection: "row", alignItems: "center", marginBottom: 20 },
  ratingBlockRTL: { flexDirection: "row-reverse" },
  ratingNumber: { fontSize: 48, fontWeight: "700", color: colors.primary, marginRight: 16 },
  ratingMeta: { flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  reviewCountText: { fontSize: 14, color: "#6b7280", marginLeft: 8 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  filterRowRTL: { flexDirection: "row-reverse" },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#d1d5db",
    backgroundColor: "#fff",
  },
  filterChipActive: { borderColor: colors.primary, backgroundColor: "#dbeafe" },
  filterChipHover: { transform: [{ translateY: -1 }] },
  filterChipText: { fontSize: 12, fontWeight: "700", color: "#374151" },
  filterChipTextActive: { color: colors.primary },
  clearFilterBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  clearFilterText: { color: "#3b82f6", fontSize: 12, fontWeight: "700" },
  breakdown: { marginBottom: 20 },
  breakdownRow: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  breakdownRowRTL: { flexDirection: "row-reverse" },
  breakdownLabel: { fontSize: 13, color: "#374151", width: 100 },
  barBg: { flex: 1, height: 8, backgroundColor: "#e5e7eb", borderRadius: 4, overflow: "hidden", marginHorizontal: 8 },
  barFill: { height: "100%", backgroundColor: colors.primary, borderRadius: 4 },
  breakdownValue: { fontSize: 13, fontWeight: "600", color: "#111827", width: 28 },
  card: {
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    ...(Platform.OS === "web" ? { cursor: "pointer", boxShadow: "0 2px 10px rgba(0,0,0,0.05)" } : {}),
  },
  cardHover: {
    backgroundColor: "#f3f4f6",
    ...(Platform.OS === "web" ? { boxShadow: "0 8px 18px rgba(0,0,0,0.08)" } : {}),
  },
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
  avatarText: { fontSize: 18, fontWeight: "700", color: colors.primary },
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
  writeReviewText: { fontSize: 14, fontWeight: "600", color: colors.primary },
});
