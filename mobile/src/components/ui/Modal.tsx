/**
 * Modal: bottom sheet or full screen, header with close, scrollable content. RTL-aware.
 */
import React from "react";

import {
  Modal as RNModal,
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  ViewStyle,
  I18nManager,
} from "react-native";

import { useTranslation } from "react-i18next";

import { colors, spacing, typography, radius } from "./theme";

export interface ModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  fullScreen?: boolean;
  scrollable?: boolean;
  contentStyle?: ViewStyle;
}

export function Modal({
  visible,
  onClose,
  title,
  children,
  fullScreen = false,
  scrollable = true,
  contentStyle,
}: ModalProps) {
  const { t } = useTranslation();
  const ContentWrapper = scrollable ? ScrollView : View;
  const contentProps = scrollable
    ? { contentContainerStyle: [styles.scrollContent, contentStyle] as ViewStyle }
    : { style: [styles.content, contentStyle] as ViewStyle };

  return (
    <RNModal
      visible={visible}
      transparent
      animationType={fullScreen ? "slide" : "fade"}
      onRequestClose={onClose}
      accessibilityViewIsModal
      accessibilityLabel={title ?? t("ui.close_modal")}
    >
      <Pressable style={[styles.backdrop, fullScreen && styles.backdropFull]} onPress={onClose}>
        <Pressable
          style={[styles.panel, fullScreen && styles.panelFull]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.header, I18nManager.isRTL && styles.headerRTL]}>
            {title ? (
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
            ) : null}
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={t("ui.close_modal")}
              style={styles.closeBtn}
            >
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>
          <ContentWrapper {...contentProps}>{children}</ContentWrapper>
        </Pressable>
      </Pressable>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  backdropFull: {
    justifyContent: "flex-start",
  },
  panel: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: "85%",
  },
  panelFull: {
    flex: 1,
    maxHeight: undefined,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.gray200,
  },
  headerRTL: {
    flexDirection: "row-reverse",
  },
  title: {
    ...typography.lg,
    fontWeight: "600",
    color: colors.gray900,
    flex: 1,
  },
  closeBtn: {
    padding: spacing[2],
  },
  closeText: {
    fontSize: 20,
    color: colors.gray600,
  },
  content: {
    padding: spacing[4],
  },
  scrollContent: {
    padding: spacing[4],
    paddingBottom: spacing[8],
  },
});
