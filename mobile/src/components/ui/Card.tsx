/**
 * Card with optional header/content/footer slots, shadow, pressable variant. RTL-aware.
 */
import React from "react";

import { View, Pressable, I18nManager } from "react-native";

import { cn } from "./Button";

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  /** Optional header slot */
  header?: React.ReactNode;
  /** Optional footer slot */
  footer?: React.ReactNode;
  /** When true, entire card is pressable */
  pressable?: boolean;
  onPress?: () => void;
  /** Accessibility label when pressable */
  accessibilityLabel?: string;
}

export function Card({
  children,
  className,
  header,
  footer,
  pressable = false,
  onPress,
  accessibilityLabel,
}: CardProps) {
  const isRTL = I18nManager.isRTL;
  const baseClass =
    "bg-white rounded-xl shadow-md border border-gray-200 overflow-hidden";

  const content = (
    <>
      {header ? (
        <View
          className="border-b border-gray-100 p-4"
          style={isRTL ? { flexDirection: "row-reverse" } : undefined}
        >
          {header}
        </View>
      ) : null}
      <View className="p-4">{children}</View>
      {footer ? (
        <View
          className="border-t border-gray-100 p-4"
          style={isRTL ? { flexDirection: "row-reverse" } : undefined}
        >
          {footer}
        </View>
      ) : null}
    </>
  );

  if (pressable && onPress) {
    return (
      <Pressable
        onPress={onPress}
        className={cn(baseClass, className)}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => (pressed ? { opacity: 0.95 } : undefined)}
      >
        {content}
      </Pressable>
    );
  }

  return <View className={cn(baseClass, className)}>{content}</View>;
}
