import React from "react";

import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { colors, radius, spacing, typography } from "@/components/ui/theme";
import type { RoomTypeKey } from "@/store/roomsStore";

const AMENITY_LABELS: Record<string, string> = {
  wifi: "WiFi",
  ac: "AC",
  tv: "TV",
  security: "Security",
  housekeeping: "Housekeeping",
  parking: "Parking",
  gym: "Gym",
  pool: "Pool",
};

export interface AppliedFilterChipsProps {
  roomTypes: RoomTypeKey[];
  priceMin: number | null;
  priceMax: number | null;
  amenityIds: string[];
  checkIn: string | null;
  checkOut: string | null;
  isRTL: boolean;
  onClearAll: () => void;
  onClearRoomType: (type: RoomTypeKey) => void;
  onClearPrice: () => void;
  onClearAmenity: (id: string) => void;
  onClearDates: () => void;
}

export function AppliedFilterChips({
  roomTypes,
  priceMin,
  priceMax,
  amenityIds,
  checkIn,
  checkOut,
  isRTL,
  onClearAll,
  onClearRoomType,
  onClearPrice,
  onClearAmenity,
  onClearDates,
}: AppliedFilterChipsProps) {
  const { t } = useTranslation();
  const chips: { key: string; label: string; onClear: () => void }[] = [];

  roomTypes.forEach((type) => {
    chips.push({
      key: `type-${type}`,
      label: t(`rooms.filters.types.${type}`, { defaultValue: type }),
      onClear: () => onClearRoomType(type),
    });
  });

  if (priceMin != null || priceMax != null) {
    const min = priceMin ?? 0;
    const max = priceMax != null ? `$${priceMax}` : "+";
    chips.push({
      key: "price",
      label: `$${min}–${max}`,
      onClear: onClearPrice,
    });
  }

  amenityIds.forEach((id) => {
    chips.push({
      key: `amenity-${id}`,
      label: AMENITY_LABELS[id] ?? id,
      onClear: () => onClearAmenity(id),
    });
  });

  if (checkIn || checkOut) {
    chips.push({
      key: "dates",
      label: checkIn && checkOut ? `${checkIn} → ${checkOut}` : t("rooms.filters.availability"),
      onClear: onClearDates,
    });
  }

  if (chips.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.row, isRTL && styles.rowRTL]}
      >
        {chips.map((chip) => (
          <Pressable
            key={chip.key}
            onPress={chip.onClear}
            style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
            accessibilityLabel={`${chip.label}, ${t("common.clear")}`}
          >
            <Text style={styles.chipText}>{chip.label}</Text>
            <MaterialCommunityIcons name="close-circle" size={16} color={colors.primary} />
          </Pressable>
        ))}
        <Pressable onPress={onClearAll} style={styles.clearAll} accessibilityRole="button">
          <Text style={styles.clearAllText}>{t("rooms.filters.clear_all")}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing[4] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    paddingVertical: spacing[1],
  },
  rowRTL: { flexDirection: "row-reverse" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: "rgba(30, 64, 175, 0.08)",
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 44,
  },
  chipPressed: { opacity: 0.85 },
  chipText: { ...typography.sm, fontWeight: "600", color: colors.primary },
  clearAll: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    minHeight: 44,
    justifyContent: "center",
  },
  clearAllText: { ...typography.sm, fontWeight: "700", color: colors.accent },
});
