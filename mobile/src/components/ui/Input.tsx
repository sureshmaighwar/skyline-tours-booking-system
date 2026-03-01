/**
 * Text Input with label, error, secure toggle, icon, and keyboard options.
 */
import React, { useState } from "react";
import {
  View,
  TextInput as RNTextInput,
  Text,
  StyleSheet,
  ViewStyle,
  TouchableOpacity,
} from "react-native";
import type { TextInputProps as RNTextInputProps } from "react-native";
import { colors, spacing, typography, radius } from "./theme";

export interface InputProps extends Omit<RNTextInputProps, "style"> {
  label?: string;
  error?: string;
  secureTextEntry?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  containerStyle?: ViewStyle;
  inputStyle?: ViewStyle;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  keyboardType?: "default" | "email-address" | "numeric" | "phone-pad" | "visible-password";
}

export function Input({
  label,
  error,
  secureTextEntry = false,
  leftIcon,
  rightIcon,
  containerStyle,
  inputStyle,
  autoCapitalize = "none",
  keyboardType = "default",
  ...rest
}: InputProps) {
  const [secure, setSecure] = useState(secureTextEntry);
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text
          accessibilityRole="text"
          style={[styles.label, error ? styles.labelError : null]}
        >
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputWrap,
          isFocused && styles.inputFocused,
          error ? styles.inputError : null,
        ]}
      >
        {leftIcon ? <View style={styles.leftIcon}>{leftIcon}</View> : null}
        <RNTextInput
          style={[styles.input, leftIcon ? styles.inputWithLeftIcon : null, inputStyle]}
          placeholderTextColor={colors.gray500}
          onFocus={(e) => {
            setIsFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            rest.onBlur?.(e);
          }}
          autoCapitalize={autoCapitalize}
          keyboardType={keyboardType}
          secureTextEntry={secure}
          accessibilityLabel={label}
          accessibilityHint={error}
          accessibilityState={{ disabled: rest.editable === false }}
          {...rest}
        />
        {secureTextEntry ? (
          <TouchableOpacity
            onPress={() => setSecure((s) => !s)}
            style={styles.secureToggle}
            accessibilityRole="button"
            accessibilityLabel={secure ? "Show password" : "Hide password"}
          >
            <Text style={styles.secureToggleText}>{secure ? "Show" : "Hide"}</Text>
          </TouchableOpacity>
        ) : rightIcon ? (
          <View style={styles.rightIcon}>{rightIcon}</View>
        ) : null}
      </View>
      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          style={styles.errorText}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing[4],
  },
  label: {
    ...typography.sm,
    fontWeight: "500",
    color: colors.gray700,
    marginBottom: spacing[1],
  },
  labelError: {
    color: colors.error,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.gray300,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    minHeight: 48,
  },
  inputFocused: {
    borderColor: colors.primary,
  },
  inputError: {
    borderColor: colors.error,
  },
  input: {
    flex: 1,
    ...typography.base,
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    color: colors.gray900,
  },
  inputWithLeftIcon: {
    paddingLeft: spacing[2],
  },
  leftIcon: {
    paddingLeft: spacing[4],
  },
  rightIcon: {
    paddingRight: spacing[4],
  },
  secureToggle: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
  secureToggleText: {
    ...typography.sm,
    color: colors.primary,
    fontWeight: "500",
  },
  errorText: {
    ...typography.xs,
    color: colors.error,
    marginTop: spacing[1],
    marginLeft: spacing[1],
  },
});

export default Input;
