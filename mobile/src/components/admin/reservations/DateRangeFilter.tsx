import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import {
  format,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  startOfDay,
} from "date-fns";

import { Input } from "@/components/ui";
import { colors, radius, spacing, typography } from "@/components/ui/theme";

export interface DateRangeFilterProps {
  checkInFrom: string;
  checkInTo: string;
  checkOutFrom: string;
  checkOutTo: string;
  onChange: (patch: {
    checkInFrom?: string;
    checkInTo?: string;
    checkOutFrom?: string;
    checkOutTo?: string;
  }) => void;
  labelFor: (key: string, def: string) => string;
}

type Preset = "today" | "week" | "month" | "clear";

export function DateRangeFilter({
  checkInFrom,
  checkInTo,
  checkOutFrom,
  checkOutTo,
  onChange,
  labelFor,
}: DateRangeFilterProps) {
  const applyPreset = (p: Preset) => {
    const today = startOfDay(new Date());
    if (p === "clear") {
      onChange({ checkInFrom: "", checkInTo: "", checkOutFrom: "", checkOutTo: "" });
      return;
    }
    if (p === "today") {
      const d = format(today, "yyyy-MM-dd");
      onChange({ checkInFrom: d, checkInTo: d, checkOutFrom: "", checkOutTo: "" });
      return;
    }
    if (p === "week") {
      const a = format(startOfWeek(today, { weekStartsOn: 1 }), "yyyy-MM-dd");
      const b = format(endOfWeek(today, { weekStartsOn: 1 }), "yyyy-MM-dd");
      onChange({ checkInFrom: a, checkInTo: b, checkOutFrom: "", checkOutTo: "" });
      return;
    }
    const a = format(startOfMonth(today), "yyyy-MM-dd");
    const b = format(endOfMonth(today), "yyyy-MM-dd");
    onChange({ checkInFrom: a, checkInTo: b, checkOutFrom: "", checkOutTo: "" });
  };

  return (
    <View style={styles.block}>
      <Text style={styles.title}>{labelFor("reservations.section_dates", "Dates")}</Text>
      <View style={styles.presets}>
        {(
          [
            ["today", "reservations.preset_today", "Today"],
            ["week", "reservations.preset_week", "This week"],
            ["month", "reservations.preset_month", "This month"],
            ["clear", "reservations.preset_clear", "Clear"],
          ] as const
        ).map(([key, i18nKey, def]) => (
          <Pressable key={key} onPress={() => applyPreset(key)} style={styles.presetChip}>
            <Text style={styles.presetText}>{labelFor(i18nKey, def)}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.sub}>{labelFor("reservations.check_in_range", "Check-in range")}</Text>
      <View style={styles.pair}>
        <View style={styles.half}>
          <Input
            label={labelFor("reservations.check_in_from", "From")}
            value={checkInFrom}
            onChangeText={(v) => onChange({ checkInFrom: v })}
            placeholder={labelFor("reservations.date_placeholder", "YYYY-MM-DD")}
            autoCapitalize="none"
          />
        </View>
        <View style={styles.half}>
          <Input
            label={labelFor("reservations.check_in_to", "To")}
            value={checkInTo}
            onChangeText={(v) => onChange({ checkInTo: v })}
            placeholder={labelFor("reservations.date_placeholder", "YYYY-MM-DD")}
            autoCapitalize="none"
          />
        </View>
      </View>
      <Text style={styles.sub}>{labelFor("reservations.check_out_range", "Check-out range")}</Text>
      <View style={styles.pair}>
        <View style={styles.half}>
          <Input
            label={labelFor("reservations.check_out_from", "From")}
            value={checkOutFrom}
            onChangeText={(v) => onChange({ checkOutFrom: v })}
            placeholder={labelFor("reservations.date_placeholder", "YYYY-MM-DD")}
            autoCapitalize="none"
          />
        </View>
        <View style={styles.half}>
          <Input
            label={labelFor("reservations.check_out_to", "To")}
            value={checkOutTo}
            onChangeText={(v) => onChange({ checkOutTo: v })}
            placeholder={labelFor("reservations.date_placeholder", "YYYY-MM-DD")}
            autoCapitalize="none"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing[2] },
  title: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.gray800,
  },
  sub: { ...typography.xs, color: colors.gray600, marginTop: spacing[2] },
  presets: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2], marginTop: spacing[1] },
  presetChip: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.md,
    backgroundColor: colors.gray100,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetText: { ...typography.xs, fontWeight: "600", color: colors.primary },
  pair: { flexDirection: "row", gap: spacing[3], flexWrap: "wrap" },
  half: { flex: 1, minWidth: 140 },
});
