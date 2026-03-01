/**
 * Card with shadow, header/content/footer slots, optional pressable.
 */
import React from "react";
import { View, Pressable, StyleSheet, ViewStyle } from "react-native";
import { colors, spacing, radius, shadows } from "./theme";

export interface CardProps {
  children: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  accessibilityLabel?: string;
}

export function Card({
  children,
  header,
  footer,
  onPress,
  style,
  accessibilityLabel,
}: CardProps) {
  const content = (
    <>
      {header ? <View style={styles.header}>{header}</View> : null}
      <View style={styles.content}>{children}</View>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [
          styles.card,
          shadows.md,
          pressed && styles.pressed,
          style,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      style={[styles.card, shadows.md, style]}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="none"
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  pressed: {
    opacity: 0.9,
  },
  header: {
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.gray200,
  },
  content: {
    padding: spacing[4],
  },
  footer: {
    padding: spacing[4],
    borderTopWidth: 1,
    borderTopColor: colors.gray200,
  },
});

export default Card;
