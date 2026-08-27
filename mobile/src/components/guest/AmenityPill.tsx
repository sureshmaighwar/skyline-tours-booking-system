import React from "react";

import { View, Text, StyleSheet } from "react-native";

import { colors, radius, spacing, typography } from "@/components/ui/theme";

const AMENITY_ICONS: Record<string, string> = {
  wifi: "WiFi",
  "air conditioning": "AC",
  ac: "AC",
  tv: "TV",
  parking: "Parking",
  kitchen: "Kitchen",
  safe: "Safe",
  heating: "Heat",
};

function shortLabel(name: string): string {
  const key = name.trim().toLowerCase();
  for (const [k, v] of Object.entries(AMENITY_ICONS)) {
    if (key.includes(k)) return v;
  }
  return name.length > 12 ? `${name.slice(0, 11)}…` : name;
}

export interface AmenityPillProps {
  name: string;
}

export function AmenityPill({ name }: AmenityPillProps) {
  return (
    <View style={styles.pill}>
      <Text style={styles.text}>{shortLabel(name)}</Text>
    </View>
  );
}

export interface AmenityPillRowProps {
  amenities: { id?: number; name: string }[];
  max?: number;
  moreLabel?: string;
}

export function AmenityPillRow({ amenities, max = 4, moreLabel }: AmenityPillRowProps) {
  const shown = amenities.slice(0, max);
  const extra = amenities.length - max;
  return (
    <View style={styles.row}>
      {shown.map((a, i) => (
        <AmenityPill key={a.id ?? `${a.name}-${i}`} name={a.name} />
      ))}
      {extra > 0 && moreLabel ? (
        <View style={styles.morePill}>
          <Text style={styles.moreText}>{moreLabel.replace("{{count}}", String(extra))}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
  },
  pill: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    backgroundColor: "rgba(30, 64, 175, 0.08)",
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: "rgba(30, 64, 175, 0.12)",
  },
  text: {
    ...typography.xs,
    fontWeight: "700",
    color: colors.primary,
  },
  morePill: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    backgroundColor: colors.gray100,
    borderRadius: radius.full,
  },
  moreText: {
    ...typography.xs,
    fontWeight: "600",
    color: colors.gray600,
  },
});
