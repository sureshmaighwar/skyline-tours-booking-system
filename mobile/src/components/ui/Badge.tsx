/**
 * Badge with variants (success, warning, error, info), sizes, text and icon. RTL-aware.
 */
import React from "react";

import { View, Text, StyleSheet, ViewStyle, I18nManager } from "react-native";

import { colors, spacing, typography, radius } from "./theme";

export type BadgeVariant = "success" | "warning" | "error" | "info";
export type BadgeSize = "sm" | "md" | "lg";

export interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  size?: BadgeSize;
  icon?: React.ReactNode;
  style?: ViewStyle;
}

const variantStyles: Record<BadgeVariant, { bg: string; text: string }> = {
  success: { bg: "#e8f5e9", text: colors.success },
  warning: { bg: "#fff3e0", text: colors.warning },
  error: { bg: "#ffebee", text: colors.error },
  info: { bg: "#e3f2fd", text: colors.info },
};

const sizeStyles: Record<BadgeSize, { paddingVertical: number; paddingHorizontal: number; fontSize: number }> = {
  sm: { paddingVertical: 2, paddingHorizontal: spacing[2], fontSize: typography.xs.fontSize },
  md: { paddingVertical: spacing[1], paddingHorizontal: spacing[3], fontSize: typography.sm.fontSize },
  lg: { paddingVertical: spacing[2], paddingHorizontal: spacing[4], fontSize: typography.base.fontSize },
};

export function Badge({
  children,
  variant = "info",
  size = "md",
  icon,
  style,
}: BadgeProps) {
  const v = variantStyles[variant];
  const s = sizeStyles[size];

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: v.bg,
          paddingVertical: s.paddingVertical,
          paddingHorizontal: s.paddingHorizontal,
          flexDirection: I18nManager.isRTL ? "row-reverse" : "row",
        },
        style,
      ]}
      accessibilityRole="text"
    >
      {icon ? <View style={[styles.icon, I18nManager.isRTL && styles.iconRTL]}>{icon}</View> : null}
      <Text style={[styles.text, { color: v.text, fontSize: s.fontSize }]}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: "center",
    alignSelf: "flex-start",
    borderRadius: radius.full,
  },
  icon: {
    marginRight: spacing[1],
  },
  iconRTL: {
    marginRight: 0,
    marginLeft: spacing[1],
  },
  text: {
    fontWeight: "600",
  },
});

export default Badge;
