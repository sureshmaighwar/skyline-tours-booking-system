import React from "react";
import { Text, StyleSheet, View } from "react-native";

import { colors, radius, spacing, typography } from "@/components/ui/theme";

export type PaymentBadgeVariant = "paid" | "partial" | "pending" | "refunded";

const VARIANT_STYLES: Record<PaymentBadgeVariant, { bg: string; fg: string }> = {
  paid: { bg: "#d1fae5", fg: "#047857" },
  partial: { bg: "#fef3c7", fg: "#b45309" },
  pending: { bg: colors.gray200, fg: colors.gray700 },
  refunded: { bg: "#dbeafe", fg: colors.primary },
};

export interface PaymentBadgeProps {
  variant: PaymentBadgeVariant;
  label: string;
  size?: "sm" | "md";
}

export function PaymentBadge({ variant, label, size = "md" }: PaymentBadgeProps) {
  const v = VARIANT_STYLES[variant] ?? VARIANT_STYLES.pending;
  const pad = size === "sm" ? { px: spacing[2], py: 2 } : { px: spacing[3], py: 4 };
  return (
    <View
      style={[styles.wrap, { backgroundColor: v.bg, paddingHorizontal: pad.px, paddingVertical: pad.py }]}
      accessibilityRole="text"
      accessibilityLabel={label}
    >
      <Text style={[size === "sm" ? typography.xs : typography.sm, styles.text, { color: v.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function mapPaymentStatusToBadge(raw: string | null | undefined): { variant: PaymentBadgeVariant; key: string } {
  const s = (raw ?? "").toLowerCase();
  if (s.includes("refund")) return { variant: "refunded", key: "refunded" };
  if (s.includes("paid") && !s.includes("unpaid")) return { variant: "paid", key: "paid" };
  if (s.includes("partial")) return { variant: "partial", key: "partial" };
  return { variant: "pending", key: "pending" };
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
