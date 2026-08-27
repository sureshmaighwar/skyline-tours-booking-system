import React from "react";

import { View, Text, I18nManager, StyleSheet } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";

import { colors, radius, spacing, typography } from "@/components/ui/theme";

export interface SpecChipProps {
  icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
  label: string;
  value: string;
}

export function SpecChip({ icon, label, value }: SpecChipProps) {
  const isRTL = I18nManager.isRTL;
  return (
    <View style={[styles.chip, isRTL && styles.chipRTL]}>
      <View style={styles.iconWrap}>
        <MaterialCommunityIcons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={styles.textWrap}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    backgroundColor: colors.gray50,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    minWidth: 120,
    flex: 1,
  },
  chipRTL: {
    flexDirection: "row-reverse",
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: "rgba(30, 64, 175, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    ...typography.xs,
    fontWeight: "700",
    color: colors.gray500,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  value: {
    ...typography.base,
    fontWeight: "700",
    color: colors.gray900,
    marginTop: 2,
  },
});
