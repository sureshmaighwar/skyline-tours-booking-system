import React from "react";

import { View, Text, I18nManager, StyleSheet } from "react-native";

import { colors, spacing, typography } from "@/components/ui/theme";
import { formatCurrency } from "@/utils/currency";

export interface PriceBlockProps {
  pricePerNight: number | string;
  perNightLabel: string;
  meta?: string;
  size?: "md" | "lg";
}

export function PriceBlock({ pricePerNight, perNightLabel, meta, size = "lg" }: PriceBlockProps) {
  const isRTL = I18nManager.isRTL;
  const large = size === "lg";
  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <Text style={[styles.price, large && styles.priceLg]}>{formatCurrency(pricePerNight)}</Text>
      <Text style={styles.perNight}>{perNightLabel}</Text>
      {meta ? <Text style={styles.meta}>{meta}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 2,
  },
  wrapRTL: {
    alignItems: "flex-end",
  },
  price: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: -0.4,
  },
  priceLg: {
    fontSize: 28,
    lineHeight: 34,
  },
  perNight: {
    ...typography.sm,
    fontWeight: "600",
    color: colors.gray600,
  },
  meta: {
    ...typography.xs,
    color: colors.gray500,
    marginTop: spacing[1],
  },
});
