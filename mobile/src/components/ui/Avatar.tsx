/**
 * Avatar with image or initials fallback, sizes, optional status indicator. RTL-aware.
 */
import React from "react";

import { View, Text, Image, StyleSheet, ImageSourcePropType, I18nManager } from "react-native";

import { colors, typography, radius } from "./theme";

export type AvatarSize = "sm" | "md" | "lg" | "xl";

export interface AvatarProps {
  source?: ImageSourcePropType | string;
  name?: string;
  size?: AvatarSize;
  status?: "online" | "offline";
}

const sizeMap: Record<AvatarSize, number> = {
  sm: 32,
  md: 40,
  lg: 56,
  xl: 80,
};

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((s) => s[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function Avatar({
  source,
  name = "",
  size = "md",
  status,
}: AvatarProps) {
  const dimension = sizeMap[size];
  const hasImage = typeof source === "string" ? source.length > 0 : !!source;

  return (
    <View
      style={[styles.wrap, { width: dimension, height: dimension }]}
      accessibilityRole="image"
      accessibilityLabel={name ? `Avatar for ${name}` : "Avatar"}
    >
      {hasImage ? (
        <Image
          source={typeof source === "string" ? { uri: source } : (source as ImageSourcePropType)}
          style={[styles.img, { width: dimension, height: dimension, borderRadius: dimension / 2 }]}
          resizeMode="cover"
        />
      ) : (
        <View
          style={[
            styles.initials,
            {
              width: dimension,
              height: dimension,
              borderRadius: dimension / 2,
              backgroundColor: colors.primary,
            },
          ]}
        >
          <Text
            style={[
              styles.initialsText,
              {
                fontSize: dimension <= 32 ? typography.xs.fontSize : dimension <= 40 ? typography.sm.fontSize : typography.base.fontSize,
              },
            ]}
          >
            {name ? getInitials(name) : "?"}
          </Text>
        </View>
      )}
      {status ? (
        <View
          style={[
            styles.status,
            {
              width: dimension * 0.28,
              height: dimension * 0.28,
              borderRadius: (dimension * 0.28) / 2,
              borderWidth: 2,
              borderColor: colors.white,
              backgroundColor: status === "online" ? colors.success : colors.gray400,
              ...(I18nManager.isRTL ? { left: 0, bottom: 0 } : { right: 0, bottom: 0 }),
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "relative",
  },
  img: {
    borderRadius: radius.full,
  },
  initials: {
    alignItems: "center",
    justifyContent: "center",
  },
  initialsText: {
    color: colors.white,
    fontWeight: "600",
  },
  status: {
    position: "absolute",
  },
});

export default Avatar;
