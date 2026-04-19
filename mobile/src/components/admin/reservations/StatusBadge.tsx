import React from "react";
import { Text, StyleSheet, View } from "react-native";

import { colors, radius, spacing, typography } from "@/components/ui/theme";

export type StatusBadgeVariant = "confirmed" | "canceled" | "hold" | "pending" | "completed";

const VARIANT_STYLES: Record<
  StatusBadgeVariant,
  { bg: string; fg: string; border?: string }
> = {
  confirmed: { bg: "#d1fae5", fg: "#047857" },
  canceled: { bg: "#fee2e2", fg: "#b91c1c" },
  hold: { bg: "#fef3c7", fg: "#b45309" },
  pending: { bg: colors.gray200, fg: colors.gray700 },
  completed: { bg: "#dbeafe", fg: colors.primary },
};

export interface StatusBadgeProps {
  status: StatusBadgeVariant;
  label: string;
  size?: "sm" | "md" | "lg";
}

export function StatusBadge({ status, label, size = "md" }: StatusBadgeProps) {
  const v = VARIANT_STYLES[status] ?? VARIANT_STYLES.pending;
  const pad = size === "sm" ? { px: spacing[2], py: 2 } : size === "lg" ? { px: spacing[4], py: spacing[2] } : { px: spacing[3], py: 4 };
  const textStyle = size === "sm" ? typography.xs : size === "lg" ? typography.base : typography.sm;
  return (
    <View
      style={[
        styles.wrap,
        { backgroundColor: v.bg, paddingHorizontal: pad.px, paddingVertical: pad.py },
      ]}
      accessibilityRole="text"
      accessibilityLabel={label}
    >
      <Text style={[textStyle, styles.text, { color: v.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function mapReservationStatusToBadge(
  raw: string | null | undefined
): { variant: StatusBadgeVariant; key: string } {
  const s = (raw ?? "").toLowerCase();
  if (s.includes("cancel")) return { variant: "canceled", key: "canceled" };
  if (s.includes("hold")) return { variant: "hold", key: "hold" };
  if (s.includes("complet")) return { variant: "completed", key: "completed" };
  if (s.includes("confirm")) return { variant: "confirmed", key: "confirmed" };
  if (s.includes("pend")) return { variant: "pending", key: "pending" };
  return { variant: "pending", key: "unknown" };
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: "flex-start",
    borderRadius: radius.full,
  },
  text: {
    fontWeight: "700",
  },
});
