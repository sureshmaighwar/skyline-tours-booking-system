/**
 * Toast: success, error, warning, info. Auto-dismiss, position, optional action. Multi-language messages.
 */
import React, { useEffect } from "react";

import { View, Text, StyleSheet, Pressable, Dimensions, I18nManager } from "react-native";

import { useTranslation } from "react-i18next";

import { colors, spacing, typography, radius } from "./theme";

export type ToastVariant = "success" | "error" | "warning" | "info";
export type ToastPosition = "top" | "bottom";

export interface ToastProps {
  message: string;
  variant?: ToastVariant;
  position?: ToastPosition;
  visible: boolean;
  onDismiss: () => void;
  autoDismissMs?: number;
  actionLabel?: string;
  onAction?: () => void;
}

const variantStyles: Record<ToastVariant, { bg: string; text: string }> = {
  success: { bg: colors.success, text: colors.white },
  error: { bg: colors.error, text: colors.white },
  warning: { bg: colors.warning, text: colors.white },
  info: { bg: colors.info, text: colors.white },
};

export function Toast({
  message,
  variant = "info",
  position = "bottom",
  visible,
  onDismiss,
  autoDismissMs = 5000,
  actionLabel,
  onAction,
}: ToastProps) {
  const v = variantStyles[variant];
  const { t } = useTranslation();

  useEffect(() => {
    if (!visible || !autoDismissMs) return;
    const t = setTimeout(onDismiss, autoDismissMs);
    return () => clearTimeout(t);
  }, [visible, autoDismissMs, onDismiss]);

  if (!visible) return null;

  return (
    <View
      style={[
        styles.container,
        position === "top" ? styles.top : styles.bottom,
        I18nManager.isRTL && { left: spacing[4], right: spacing[4] },
      ]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <View style={[styles.toast, { backgroundColor: v.bg }, I18nManager.isRTL && styles.toastRTL]}>
        <Text style={[styles.message, { color: v.text }]} numberOfLines={2}>
          {message}
        </Text>
        <View style={[styles.actions, I18nManager.isRTL && styles.actionsRTL]}>
          {actionLabel && onAction ? (
            <Pressable
              onPress={onAction}
              accessibilityRole="button"
              accessibilityLabel={actionLabel}
              style={styles.actionBtn}
            >
              <Text style={styles.actionText}>{actionLabel}</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={onDismiss}
            accessibilityRole="button"
            accessibilityLabel={t("ui.dismiss_toast")}
            style={styles.actionBtn}
          >
            <Text style={styles.actionText}>{t("common.dismiss")}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const { width } = Dimensions.get("window");

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: spacing[4],
    right: spacing[4],
    zIndex: 9999,
  },
  top: {
    top: spacing[12],
  },
  bottom: {
    bottom: spacing[12],
  },
  toast: {
    borderRadius: radius.lg,
    padding: spacing[4],
    maxWidth: width - spacing[8],
  },
  toastRTL: {
    flexDirection: "row-reverse",
  },
  message: {
    ...typography.sm,
    marginBottom: spacing[2],
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[4],
  },
  actionsRTL: {
    flexDirection: "row-reverse",
  },
  actionBtn: {
    paddingVertical: spacing[1],
  },
  actionText: {
    ...typography.sm,
    color: colors.white,
    fontWeight: "600",
    textDecorationLine: "underline",
  },
});

export default Toast;
