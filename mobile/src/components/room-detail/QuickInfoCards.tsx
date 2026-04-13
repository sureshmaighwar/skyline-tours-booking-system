/**
 * Quick info cards: 4 columns, icon 48px, label 14px, value 18px bold primary. White card, xl rounded, md shadow.
 */
import React from "react";

import { View, Text, useWindowDimensions, I18nManager, StyleSheet, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

export interface QuickInfoCardsProps {
  maxGuests?: number;
  sizeSqft?: number;
  /** Prefer metric from API (`rooms.area_m2`) when set */
  areaM2?: number | null;
  floor?: number;
  viewType?: string;
}

const CARD_ICONS: Record<string, string> = {
  guests: "account-group-outline",
  size: "ruler-square",
  floor: "floor-plan",
  view: "view-grid-outline",
};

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

  const sizeLabel =
    areaM2 != null && !Number.isNaN(Number(areaM2))
      ? `${Number(areaM2)} m²`
      : sizeSqft != null
        ? `${sizeSqft} sqft`
        : "—";

  const items = [
    {
      key: "guests",
      icon: CARD_ICONS.guests,
      label: t("rooms.max_guests"),
      value: maxGuests != null ? String(maxGuests) : "—",
    },
    {
      key: "size",
      icon: CARD_ICONS.size,
      label: t("rooms.size"),
      value: sizeLabel,
    },
    {
      key: "floor",
      icon: CARD_ICONS.floor,
      label: t("rooms.floor"),
      value: floor != null ? String(floor) : "—",
    },
    {
      key: "view",
      icon: CARD_ICONS.view,
      label: t("rooms.view"),
      value: viewType || "—",
    },
  ];

  const numCols = width >= 1024 ? 4 : width >= 768 ? 2 : 1;
  const gap = 16;
  const cardWidth = width >= 768
    ? (width - 48 - gap * (numCols - 1)) / numCols
    : (width - 48 - gap) / 2;

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <View style={[styles.grid, { marginHorizontal: -gap / 2 }]}>
        {items.map((item) => (
          <View
            key={item.key}
            style={[
              styles.card,
              {
                width: cardWidth,
                marginHorizontal: gap / 2,
                marginBottom: gap,
              },
            ]}
          >
            <MaterialCommunityIcons
              name={item.icon as any}
              size={48}
              color="#1e40af"
              style={styles.icon}
            />
            <Text style={styles.label}>{item.label}</Text>
            <Text style={styles.value}>{item.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 24, paddingBottom: 24 },
  wrapRTL: { writingDirection: "rtl" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 14,
    alignItems: "flex-start",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }
      : { elevation: 3, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 }),
  },
  icon: { marginBottom: 8 },
  label: {
    fontSize: 12,
    color: "#6b7280",
    marginBottom: 4,
  },
  value: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
});
