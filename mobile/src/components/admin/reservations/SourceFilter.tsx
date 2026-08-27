import React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, I18nManager } from "react-native";

import { colors, radius, spacing, typography } from "@/components/ui/theme";
import type { SourceFilterValue } from "@/types/adminReservations";

const ITEMS: { key: SourceFilterValue; labelKey?: string; defaultLabel: string }[] = [
  { key: "all", defaultLabel: "All sources" },
  { key: "ota", labelKey: "reservations.source_all_ota", defaultLabel: "All OTAs" },
  { key: "booking.com", defaultLabel: "Booking.com" },
  { key: "airbnb", defaultLabel: "Airbnb" },
  { key: "expedia", defaultLabel: "Expedia" },
  { key: "direct", defaultLabel: "Direct" },
  { key: "walk_in", defaultLabel: "Walk-in" },
  { key: "phone", defaultLabel: "Phone" },
];

export interface SourceFilterProps {
  value: SourceFilterValue;
  onChange: (v: SourceFilterValue) => void;
  labelFor: (key: string, def: string) => string;
  chipLayout?: "scroll" | "wrap";
}

export function SourceFilter({ value, onChange, labelFor, chipLayout = "scroll" }: SourceFilterProps) {
  const rtl = I18nManager.isRTL;
  const wrap = chipLayout === "wrap";

  const chips = ITEMS.map((item) => {
    const active = value === item.key;
    const label = item.labelKey ? labelFor(item.labelKey, item.defaultLabel) : item.defaultLabel;
    return (
      <Pressable
        key={item.key}
        onPress={() => onChange(item.key)}
        style={[styles.pill, active ? styles.pillOn : styles.pillOff]}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
      >
        <Text style={[styles.pillText, active ? styles.pillTextOn : styles.pillTextOff]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    );
  });

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{labelFor("reservations.section_source", "Source")}</Text>
      {wrap ? (
        <View style={[styles.wrapRow, rtl && styles.wrapRowRtl]}>{chips}</View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, rtl && styles.rowRtl]}>
          {chips}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 0 },
  sectionTitle: {
    ...typography.xs,
    fontWeight: "700",
    color: colors.gray500,
    marginBottom: spacing[2],
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  row: { flexDirection: "row", gap: spacing[2], flexWrap: "wrap", paddingRight: spacing[4] },
  rowRtl: { flexDirection: "row-reverse" },
  wrapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
    alignItems: "center",
  },
  wrapRowRtl: { flexDirection: "row-reverse" },
  pill: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.md,
    borderWidth: 1,
  },
  pillOn: { backgroundColor: colors.secondaryLight, borderColor: colors.primary },
  pillOff: { backgroundColor: colors.gray100, borderColor: colors.border },
  pillText: { ...typography.sm, fontWeight: "600" },
  pillTextOn: { color: colors.primaryDark },
  pillTextOff: { color: colors.gray700 },
});
