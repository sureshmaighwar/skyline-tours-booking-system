/**
 * Featured rooms: "Our Premium Accommodations", responsive grid (3/2/1 columns), RoomCard with 240px image.
 */
import React from "react";
import { View, Text, useWindowDimensions, I18nManager, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { RoomCard, Button, SlideUpViewDelayed, staggerDelay } from "@/components/ui";
import type { Room } from "@/shared";

const PADDING = 24;
const GAP = 16;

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

  const numColumns =
    width >= 1024 ? 3 : width >= 768 ? 2 : 1;
  const cardWidth = numColumns > 1 ? (width - PADDING * 2 - GAP * (numColumns - 1)) / numColumns : width - PADDING * 2;

  if (isLoading) {
    return (
      <View style={[styles.section, isRTL && styles.sectionRTL]}>
        <View style={styles.skeletonTitle} />
        <View style={styles.skeletonGrid}>
          {[1, 2, 3].map((i) => (
            <View key={i} style={[styles.skeletonCard, { width: numColumns > 1 ? cardWidth : undefined }]} />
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
    <View style={[styles.section, isRTL && styles.sectionRTL]}>
      <Text style={styles.title}>{t("home.featured.title")}</Text>
      <View style={styles.grid}>
        {rooms.map((item, index) => (
          <SlideUpViewDelayed
            key={item.id}
            delayMs={staggerDelay(index)}
            style={[
              styles.cardWrap,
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
              cardWidth={numColumns > 1 ? cardWidth : undefined}
              imageHeight={240}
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
    paddingHorizontal: PADDING,
    paddingTop: 48,
    paddingBottom: 40,
  },
  sectionRTL: {
    writingDirection: "rtl",
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#1e40af",
    textAlign: "center",
    marginBottom: 32,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingBottom: 8,
  },
  cardWrap: {
    marginBottom: GAP,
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
