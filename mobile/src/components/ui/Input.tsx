/**
 * Text input with label, error, secure toggle, optional icons. RTL-aware.
 * Design system: min height 44px, border radius 8px, padding 12px, focus/error from theme.
 */
import React, { useState } from "react";

import { View, TextInput, Text, Pressable, I18nManager, StyleSheet, Platform } from "react-native";

import { cn } from "./Button";
import { colors, radius, typography } from "./theme";

const inputStyles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
  },
  wrapError: { borderColor: colors.error },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: typography.base.fontSize,
    color: colors.gray900,
  },
});

export interface InputProps extends Omit<React.ComponentProps<typeof TextInput>, "style"> {
  label?: string;
  error?: string;
  containerClassName?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  secureTextEntry?: boolean;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  keyboardType?: "default" | "email-address" | "numeric" | "phone-pad" | "decimal-pad" | "url" | "number-pad";
  accessibilityLabel?: string;
  accessibilityLabelPasswordVisible?: string;
  accessibilityLabelPasswordHidden?: string;
  className?: string;
  /** Web: forwarded to the underlying &lt;input name&gt; (helps autofill map fields correctly). */
  name?: string;
}

export function Input({
  label,
  error,
  containerClassName,
  leftIcon,
  rightIcon,
  secureTextEntry = false,
  autoCapitalize,
  keyboardType = "default",
  accessibilityLabel,
  accessibilityLabelPasswordVisible,
  accessibilityLabelPasswordHidden,
  className,
  name,
  ...props
}: InputProps) {
  const [secure, setSecure] = useState(!!secureTextEntry);
  const isRTL = I18nManager.isRTL;

  return (
    <View className={cn("mb-4", containerClassName)}>
      {label ? (
        <Text className="text-gray-700 font-medium mb-1.5 text-sm" accessibilityRole="text">
          {label}
        </Text>
      ) : null}
      <View style={[inputStyles.wrap, error ? inputStyles.wrapError : null]}>
        {leftIcon ? <View className={cn("mr-2", isRTL && "ml-2 mr-0")}>{leftIcon}</View> : null}
        <TextInput
          style={[inputStyles.input, isRTL && { textAlign: "right" }]}
          placeholderTextColor={colors.gray500}
          secureTextEntry={secure}
          autoCapitalize={autoCapitalize}
          keyboardType={keyboardType}
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityRole="none"
          accessibilityState={props.editable === false ? { disabled: true } : undefined}
          {...(name != null ? ({ name } as object) : {})}
          {...props}
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => setSecure((s) => !s)}
            hitSlop={8}
            className="p-1"
            accessibilityRole="button"
            {...(Platform.OS === "web" ? ({ type: "button" } as Record<string, unknown>) : {})}
            accessibilityLabel={
              secure
                ? (accessibilityLabelPasswordHidden ?? "Show password")
                : (accessibilityLabelPasswordVisible ?? "Hide password")
            }
          >
            <Text className="text-base text-gray-500">{secure ? "Show" : "Hide"}</Text>
          </Pressable>
        ) : rightIcon ? (
          <View className={cn("ml-2", isRTL && "mr-2 ml-0")}>{rightIcon}</View>
        ) : null}
      </View>
      {error ? (
        <Text className="text-error text-sm mt-1" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
