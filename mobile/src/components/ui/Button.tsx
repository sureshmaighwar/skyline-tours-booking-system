/**
 * Reusable Button with Stayline branding. Stylish look with shadow and press animation.
 * RTL-aware, multi-language (title passed translated).
 * Min touch target 44x44, hitSlop, pressed state, optional dev logging.
 */
import React from "react";
import { Pressable, Text, ActivityIndicator, StyleSheet, Platform } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { colors, radius } from "./theme";

export function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export type ButtonVariant = "primary" | "secondary" | "outline" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends Omit<React.ComponentProps<typeof Pressable>, "children"> {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  className?: string;
  textClassName?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

const MIN_TOUCH_HEIGHT = 44;
const MIN_TOUCH_WIDTH = 44;
const HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };
const isDev =
  (typeof globalThis !== "undefined" && (globalThis as any).__DEV__ === true) ||
  (typeof process !== "undefined" && process.env?.NODE_ENV === "development");

const variantBaseStyles = StyleSheet.create({
  primary: {
    backgroundColor: colors.primary,
    borderWidth: 0,
    ...(Platform.OS === "web" ? { boxShadow: "0 2px 8px rgba(30,64,175,0.35)" } : { elevation: 3 }),
  },
  secondary: {
    backgroundColor: colors.secondary,
    borderWidth: 0,
    ...(Platform.OS === "web" ? { boxShadow: "0 2px 8px rgba(59,130,246,0.35)" } : { elevation: 2 }),
  },
  outline: {
    backgroundColor: "transparent",
    borderWidth: 2,
    borderColor: colors.primary,
    ...(Platform.OS === "web" ? { boxShadow: "0 1px 3px rgba(0,0,0,0.06)" } : {}),
  },
  danger: {
    backgroundColor: colors.error,
    borderWidth: 0,
    ...(Platform.OS === "web" ? { boxShadow: "0 2px 8px rgba(239,68,68,0.35)" } : { elevation: 2 }),
  },
});

const textColors: Record<ButtonVariant, string> = {
  primary: colors.white,
  secondary: colors.white,
  outline: colors.primary,
  danger: colors.white,
};

/** Design system: sm 44 (min touch), md 44, lg 48 */
const sizeMap = { sm: 44, md: 44, lg: 48 } as const;

export function Button({
  title,
  variant = "primary",
  size = "md",
  isLoading = false,
  className,
  textClassName,
  disabled,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  ...rest
}: ButtonProps) {
  const isBtnDisabled = disabled === true || isLoading;
  const scale = useSharedValue(1);

  const handlePress = React.useCallback(
    (e: any) => {
      if (isBtnDisabled) return;
      if (isDev && title) {
        try {
          console.log("[Button] press:", title);
        } catch (_) {}
      }
      onPress?.(e);
    },
    [isBtnDisabled, onPress, title]
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const minHeight = Math.max(sizeMap[size], MIN_TOUCH_HEIGHT);
  const minWidth = Math.max(MIN_TOUCH_WIDTH, size === "lg" ? 80 : 64);

  return (
    <Pressable
      onPressIn={() => {
        if (!isBtnDisabled) scale.value = withSpring(0.97, { damping: 15, stiffness: 400 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1);
      }}
      onPress={handlePress}
      disabled={isBtnDisabled}
      hitSlop={HIT_SLOP}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isBtnDisabled, busy: isLoading }}
      style={[styles.pressableWrap, { minHeight, minWidth }]}
      {...rest}
    >
      <Animated.View
        style={[
          styles.base,
          variantBaseStyles[variant],
          {
            minHeight,
            minWidth,
            borderRadius: radius.lg,
            paddingVertical: size === "sm" ? 10 : size === "lg" ? 14 : 12,
            paddingHorizontal: size === "sm" ? 16 : size === "lg" ? 24 : 20,
          },
          Platform.OS === "web" && !isBtnDisabled && styles.webTouchable,
          isBtnDisabled && styles.disabled,
          animatedStyle,
          style as any,
        ]}
      >
        {isLoading ? (
          <ActivityIndicator size="small" color={textColors[variant]} />
        ) : (
          <Text
            style={[styles.text, { color: textColors[variant] }]}
            className={textClassName}
          >
            {title}
          </Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressableWrap: { zIndex: 1 },
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "stretch",
  },
  disabled: { opacity: 0.6 },
  webTouchable: { cursor: "pointer" } as any,
  text: { fontSize: 16, fontWeight: "600", textAlign: "center" },
});
