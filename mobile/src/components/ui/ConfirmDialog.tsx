/**
 * In-app confirmation dialog (replaces system Alert/confirm). Web-friendly.
 */
import React from "react";

import {
  Modal as RNModal,
  View,
  Text,
  Pressable,
  StyleSheet,
  I18nManager,
  Platform,
} from "react-native";

import { useTranslation } from "react-i18next";

import { Button } from "./Button";
import { colors, spacing, typography, radius } from "./theme";

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  variant?: "danger" | "primary";
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  variant = "danger",
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const cancel = cancelLabel ?? t("common.cancel");
  const isRTL = I18nManager.isRTL;

  if (!visible) return null;

  return (
    <RNModal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      accessibilityViewIsModal
      accessibilityLabel={title}
    >
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <Text style={[styles.title, isRTL && styles.titleRTL]}>{title}</Text>
          <Text style={[styles.message, isRTL && styles.messageRTL]}>{message}</Text>
          <View style={[styles.actions, isRTL && styles.actionsRTL]}>
            <Button
              title={cancel}
              variant="outline"
              onPress={onCancel}
              style={styles.cancelBtn}
            />
            <Button
              title={confirmLabel}
              variant={variant}
              onPress={onConfirm}
              style={styles.confirmBtn}
            />
          </View>
        </Pressable>
      </Pressable>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: 24,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 8px 32px rgba(0,0,0,0.15)" }
      : { elevation: 8, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12 }),
  },
  title: {
    ...typography.lg,
    fontWeight: "700",
    color: colors.gray900,
    marginBottom: 8,
    textAlign: "left",
  },
  titleRTL: { textAlign: "right" },
  message: {
    fontSize: 15,
    color: colors.gray600,
    lineHeight: 22,
    marginBottom: 24,
    textAlign: "left",
  },
  messageRTL: { textAlign: "right" },
  actions: {
    flexDirection: "row",
    gap: 12,
    justifyContent: "flex-end",
  },
  actionsRTL: { flexDirection: "row-reverse" },
  cancelBtn: { minWidth: 100 },
  confirmBtn: { minWidth: 100 },
});
