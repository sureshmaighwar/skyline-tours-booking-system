import React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, I18nManager } from "react-native";

import { colors, radius, spacing, typography } from "@/components/ui/theme";
import type { ReservationStatusFilter } from "@/types/adminReservations";

const ITEMS: { key: ReservationStatusFilter; labelKey: string; defaultLabel: string }[] = [
  { key: "all", labelKey: "reservations.filter_all", defaultLabel: "All" },
  { key: "confirmed", labelKey: "reservations.status_confirmed", defaultLabel: "Confirmed" },
  { key: "canceled", labelKey: "reservations.status_canceled", defaultLabel: "Canceled" },
  { key: "hold", labelKey: "reservations.status_hold", defaultLabel: "Hold" },
  { key: "pending", labelKey: "reservations.status_pending", defaultLabel: "Pending" },
  { key: "completed", labelKey: "reservations.status_completed", defaultLabel: "Completed" },
];

export interface StatusFilterProps {
  value: ReservationStatusFilter;
  onChange: (v: ReservationStatusFilter) => void;
  labelFor: (key: string, def: string) => string;
  /** `wrap` = flowing chip grid (desktop); `scroll` = horizontal strip (phones). */
  chipLayout?: "scroll" | "wrap";
}

export function StatusFilter({ value, onChange, labelFor, chipLayout = "scroll" }: StatusFilterProps) {
  const rtl = I18nManager.isRTL;
  const wrap = chipLayout === "wrap";

  const chips = ITEMS.map((item) => {
    const active = value === item.key;
    return (
      <Pressable
        key={item.key}
        onPress={() => onChange(item.key)}
        style={[styles.chip, active ? styles.chipOn : styles.chipOff]}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
      >
        <Text style={[styles.chipText, active ? styles.chipTextOn : styles.chipTextOff]}>
          {labelFor(item.labelKey, item.defaultLabel)}
        </Text>
      </Pressable>
    );
  });

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{labelFor("reservations.section_status", "Status")}</Text>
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
  row: { flexDirection: "row", gap: spacing[2], paddingRight: spacing[4] },
  rowRtl: { flexDirection: "row-reverse" },
  wrapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
    alignItems: "center",
  },
  wrapRowRtl: { flexDirection: "row-reverse" },
  chip: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.md,
    borderWidth: 1,
  },
  chipOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipOff: {
    backgroundColor: colors.white,
    borderColor: colors.border,
  },
  chipText: { ...typography.sm, fontWeight: "700" },
  chipTextOn: { color: colors.white },
  chipTextOff: { color: colors.gray700 },
});
