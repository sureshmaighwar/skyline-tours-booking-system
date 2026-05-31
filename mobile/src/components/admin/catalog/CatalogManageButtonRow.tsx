import React from "react";
import { View, Text, Pressable, StyleSheet, I18nManager } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { colors, spacing, radius, typography } from "@/components/ui/theme";

export type CatalogManageButton = {
  id: string;
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
};

export interface CatalogManageButtonRowProps {
  buttons: CatalogManageButton[];
  rowDir?: "row" | "row-reverse";
}

export function CatalogManageButtonRow({ buttons, rowDir }: CatalogManageButtonRowProps) {
  const dir = rowDir ?? (I18nManager.isRTL ? "row-reverse" : "row");
  if (buttons.length === 0) return null;

  return (
    <View style={[styles.row, { flexDirection: dir }]}>
      {buttons.map((btn) => (
        <Pressable key={btn.id} onPress={btn.onPress} style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}>
          <MaterialCommunityIcons name={btn.icon} size={16} color={colors.primaryDark} />
          <Text style={styles.btnText} numberOfLines={2}>
            {btn.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexWrap: "wrap", gap: spacing[2], marginTop: spacing[2] },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: "#eff6ff",
    maxWidth: "100%",
  },
  btnPressed: { opacity: 0.85 },
  btnText: { ...typography.xs, fontWeight: "700", color: colors.primaryDark, flexShrink: 1 },
});
