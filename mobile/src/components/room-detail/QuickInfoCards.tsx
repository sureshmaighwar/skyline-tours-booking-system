/**
 * Quick facts: SpecChip row — horizontal scroll on mobile, grid on desktop.
 */
import React from "react";

import { View, ScrollView, useWindowDimensions, I18nManager, StyleSheet } from "react-native";

import { useTranslation } from "react-i18next";

import { SpecChip } from "@/components/guest";
import { spacing } from "@/components/ui/theme";

export interface QuickInfoCardsProps {
  maxGuests?: number;
  sizeSqft?: number;
  areaM2?: number | null;
  floor?: number;
  viewType?: string;
}

export function QuickInfoCards({
  maxGuests,
  sizeSqft,
  areaM2,
  floor,
  viewType,
}: QuickInfoCardsProps) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;
  const isDesktop = width >= 1024;

  const sizeLabel =
    areaM2 != null && !Number.isNaN(Number(areaM2))
      ? `${Number(areaM2)} m²`
      : sizeSqft != null
        ? `${sizeSqft} sqft`
        : "—";

  const items = [
    {
      key: "guests",
      icon: "account-group-outline" as const,
      label: t("rooms.max_guests"),
      value: maxGuests != null ? String(maxGuests) : "—",
    },
    {
      key: "size",
      icon: "ruler-square" as const,
      label: t("rooms.size"),
      value: sizeLabel,
    },
    {
      key: "floor",
      icon: "floor-plan" as const,
      label: t("rooms.floor"),
      value: floor != null ? String(floor) : "—",
    },
    {
      key: "view",
      icon: "view-grid-outline" as const,
      label: t("rooms.view"),
      value: viewType || "—",
    },
  ];

  const chips = items.map((item) => (
    <SpecChip key={item.key} icon={item.icon} label={item.label} value={item.value} />
  ));

  if (isDesktop) {
    return (
      <View style={[styles.grid, isRTL && styles.gridRTL]}>
        {chips}
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.scroll, isRTL && styles.scrollRTL]}
    >
      {chips}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[3],
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[4],
  },
  gridRTL: {
    flexDirection: "row-reverse",
  },
  scroll: {
    flexDirection: "row",
    gap: spacing[3],
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[4],
  },
  scrollRTL: {
    flexDirection: "row-reverse",
  },
});
