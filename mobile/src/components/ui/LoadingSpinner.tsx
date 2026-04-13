/**
 * Loading spinner: full-screen overlay, inline, custom size and color.
 */
import React from "react";

import {
  View,
  ActivityIndicator,
  Text,
  StyleSheet,
  Modal,
  ViewStyle,
} from "react-native";

import { useTranslation } from "react-i18next";

import { colors, spacing, typography, radius } from "./theme";

export interface LoadingSpinnerProps {
  /** Full-screen overlay when true */
  overlay?: boolean;
  /** Message under spinner (overlay only) */
  message?: string;
  size?: "small" | "large" | number;
  color?: string;
  style?: ViewStyle;
}

export function LoadingSpinner({
  overlay = false,
  message,
  size = "large",
  color = colors.primary,
  style,
}: LoadingSpinnerProps) {
  const { t } = useTranslation();
  const content = (
    <View style={[styles.inline, style]}>
      <ActivityIndicator size={size} color={color} />
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );

  if (overlay) {
    return (
      <Modal transparent visible animationType="fade">
        <View style={styles.overlay} accessibilityViewIsModal accessibilityLabel={t("common.loading")}>
          <View style={styles.overlayContent}>
            <ActivityIndicator size={size} color={color} />
            {message ? <Text style={styles.message}>{message}</Text> : null}
          </View>
        </View>
      </Modal>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  inline: {
    alignItems: "center",
    justifyContent: "center",
    padding: spacing[6],
  },
  message: {
    ...typography.sm,
    color: colors.gray600,
    marginTop: spacing[3],
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  overlayContent: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing[6],
    alignItems: "center",
    minWidth: 120,
  },
});

export default LoadingSpinner;
