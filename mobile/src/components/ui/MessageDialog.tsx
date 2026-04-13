/**
 * Single-action in-app dialog (replaces Alert.alert for info/success/error). Stayline-styled.
 */
import React from "react";

import {
  Modal as RNModal,
  View,
  Text,
  Pressable,
  StyleSheet,
  I18nManager,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { Button } from "./Button";
import { colors, spacing, radius, shadows } from "./theme";

export type MessageDialogVariant = "info" | "success" | "error";

export interface MessageDialogProps {
  visible: boolean;
  title: string;
  message: string;
  onDismiss: () => void;
  buttonLabel?: string;
  variant?: MessageDialogVariant;
}

const variantIcon: Record<MessageDialogVariant, keyof typeof MaterialCommunityIcons.glyphMap> = {
  info: "information-outline",
  success: "check-circle-outline",
  error: "alert-circle-outline",
};

const variantColor: Record<MessageDialogVariant, string> = {
  info: colors.primary,
  success: colors.success,
  error: colors.error,
};

export function MessageDialog({
  visible,
  title,
  message,
  onDismiss,
  buttonLabel,
  variant = "info",
}: MessageDialogProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const label = buttonLabel ?? t("common.close");

  if (!visible) return null;

  const vc = variantColor[variant];

  return (
    <RNModal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
      accessibilityViewIsModal
      accessibilityLabel={title}
    >
      <Pressable style={styles.backdrop} onPress={onDismiss}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={[styles.iconWrap, { backgroundColor: vc + "18" }]}>
            <MaterialCommunityIcons name={variantIcon[variant]} size={40} color={vc} />
          </View>
          <Text style={[styles.title, isRTL && styles.titleRTL]}>{title}</Text>
          <Text style={[styles.message, isRTL && styles.messageRTL]}>{message}</Text>
          <Button title={label} variant="primary" onPress={onDismiss} style={styles.btn} />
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
    padding: spacing[5],
  },
  card: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing[6],
    ...shadows.lg,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing[4],
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.gray900,
    textAlign: "center",
    marginBottom: spacing[2],
  },
  titleRTL: { writingDirection: "rtl" },
  message: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.gray600,
    textAlign: "center",
    marginBottom: spacing[5],
  },
  messageRTL: { writingDirection: "rtl" },
  btn: { minHeight: 48 },
});
