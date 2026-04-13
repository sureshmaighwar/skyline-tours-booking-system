/**
 * Featured rooms: "Our Premium Accommodations", responsive grid (3/2/1 columns), centered single-column cards, proportional image height.
 */
import React from "react";

import { View, Text, useWindowDimensions, I18nManager, StyleSheet } from "react-native";

import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { RoomCard, Button, SlideUpViewDelayed, staggerDelay } from "@/components/ui";
import type { Room } from "@/shared";

const GAP = 20;
const getPadding = (w: number) => (w < 400 ? 16 : w < 768 ? 20 : 28);
const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=1200&q=80";

export interface FeaturedRoomsSectionProps {
  rooms: Room[];
  isLoading?: boolean;
  onRetry?: () => void;
}

export function FeaturedRoomsSection({ rooms, isLoading, onRetry }: FeaturedRoomsSectionProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;
  const padding = getPadding(width);
  const innerWidth = Math.max(0, width - padding * 2);

  const numColumns = width >= 1024 ? 3 : width >= 768 ? 2 : 1;
  /** Always pass width into RoomCard so layout matches the grid; single column caps width and centers on large screens. */
  const cardWidth =
    numColumns > 1
      ? (innerWidth - GAP * (numColumns - 1)) / numColumns
      : Math.min(440, Math.max(300, innerWidth));
  const imageHeight = Math.min(268, Math.max(188, Math.round(cardWidth * 0.58)));

  if (isLoading) {
    return (
      <View style={[styles.section, isRTL && styles.sectionRTL, { paddingHorizontal: padding }]}>
        <View style={styles.skeletonTitle} />
        <View style={[styles.skeletonGrid, numColumns === 1 && styles.cardWrapSingle]}>
          {[1, 2, 3].map((i) => (
            <View key={i} style={[styles.skeletonCard, { width: cardWidth }]} />
          ))}
        </View>
      </View>
    );
  }

  if (rooms.length === 0 && onRetry) {
    return (
      <View style={styles.section}>
        <Text style={styles.emptyText}>{t("errors.network_error")}</Text>
        <Button title={t("common.retry")} onPress={onRetry} variant="outline" size="sm" />
      </View>
    );
  }

  return (
    <View style={[styles.section, isRTL && styles.sectionRTL, { paddingHorizontal: padding }]}>
      <Text style={styles.title}>{t("home.featured.title")}</Text>
      <View style={styles.grid}>
        {rooms.map((item, index) => (
          <SlideUpViewDelayed
            key={item.id}
            delayMs={staggerDelay(index)}
            style={[
              styles.cardWrap,
              numColumns === 1 && styles.cardWrapSingle,
              numColumns > 1 && {
                width: cardWidth,
                marginRight: !isRTL && index % numColumns !== numColumns - 1 ? GAP : 0,
                marginLeft: isRTL && index % numColumns !== numColumns - 1 ? GAP : 0,
              },
            ]}
          >
            <RoomCard
              room={item}
              variant="grid"
              cardWidth={cardWidth}
              imageHeight={imageHeight}
              featuredPlaceholderUri={FALLBACK_IMAGE}
            />
          </SlideUpViewDelayed>
        ))}
      </View>
      <View style={styles.ctaWrap}>
        <Button
          title={t("home.featured.view_all")}
          onPress={() => router.push("/(tabs)/rooms")}
          variant="outline"
          className="w-full"
          accessibilityLabel={t("home.featured.view_all")}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingTop: 48,
    paddingBottom: 40,
    maxWidth: "100%",
  },
  sectionRTL: {
    writingDirection: "rtl",
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#1e40af",
    textAlign: "center",
    marginBottom: 28,
    letterSpacing: -0.3,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingBottom: 12,
    justifyContent: "flex-start",
  },
  cardWrap: {
    marginBottom: GAP,
  },
  cardWrapSingle: {
    width: "100%",
    alignItems: "center",
  },
  ctaWrap: {
    marginTop: 24,
  },
  skeletonTitle: {
    height: 36,
    width: 280,
    backgroundColor: "#e5e7eb",
    borderRadius: 8,
    alignSelf: "center",
    marginBottom: 32,
  },
  skeletonGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GAP,
  },
  skeletonCard: {
    height: 320,
    backgroundColor: "#f3f4f6",
    borderRadius: 12,
  },
  emptyText: {
    color: "#6b7280",
    marginBottom: 16,
    textAlign: "center",
  },
});
