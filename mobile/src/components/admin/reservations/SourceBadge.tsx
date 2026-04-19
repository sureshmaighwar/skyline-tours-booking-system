import React from "react";
import { Text, StyleSheet, View } from "react-native";

import { colors, radius, spacing, typography } from "@/components/ui/theme";

export interface SourceBadgeProps {
  source: string | null | undefined;
  size?: "sm" | "md";
}

function palette(source: string | null | undefined): { bg: string; fg: string; label: string } {
  const s = (source ?? "").toLowerCase();
  if (!s) return { bg: "#d1fae5", fg: "#047857", label: "Direct" };
  if (s.includes("booking")) return { bg: "#dbeafe", fg: "#1e40af", label: "Booking.com" };
  if (s.includes("airbnb")) return { bg: "#fce7f3", fg: "#be185d", label: "Airbnb" };
  if (s.includes("expedia")) return { bg: "#fef9c3", fg: "#a16207", label: "Expedia" };
  return { bg: colors.gray200, fg: colors.gray800, label: source || "OTA" };
}

export function SourceBadge({ source, size = "md" }: SourceBadgeProps) {
  const { bg, fg, label } = palette(source);
  const pad = size === "sm" ? { px: spacing[2], py: 2 } : { px: spacing[3], py: 4 };
  return (
    <View style={[styles.wrap, { backgroundColor: bg, paddingHorizontal: pad.px, paddingVertical: pad.py }]}>
      <Text style={[size === "sm" ? typography.xs : typography.sm, styles.text, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: "flex-start",
    borderRadius: radius.md,
  },
  text: {
    fontWeight: "700",
  },
});
