/**
 * Header: logo, title, optional back button, right actions (notifications, settings).
 */
import React from "react";

import { View, Text, Pressable, StyleSheet, ViewStyle, I18nManager, Image } from "react-native";

import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { colors, spacing, typography } from "./theme";

import { brandLogoHorizontal } from "@/constants/brandAssets";

export interface HeaderProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  logo?: boolean;
  rightActions?: React.ReactNode;
  style?: ViewStyle;
}

export function Header({
  title,
  showBack = false,
  onBack,
  logo = true,
  rightActions,
  style,
}: HeaderProps) {
  const router = useRouter();
  const { t } = useTranslation();

  const handleBack = () => {
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
  };

  return (
    <View style={[styles.header, style]} accessibilityRole="header">
      <View style={[styles.left, I18nManager.isRTL && styles.leftRTL]}>
        {showBack ? (
          <Pressable
            onPress={handleBack}
            hitSlop={12}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel={t("ui.go_back")}
          >
            <Text style={styles.backText}>←</Text>
          </Pressable>
        ) : null}
        {logo && !title ? (
          <View style={styles.logoCard}>
            <Image source={brandLogoHorizontal} style={styles.logoImage} resizeMode="contain" />
          </View>
        ) : title ? (
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        ) : null}
      </View>
      {rightActions ? (
        <View style={[styles.right, I18nManager.isRTL && styles.rightRTL]}>{rightActions}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray200,
    minHeight: 56,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  leftRTL: {
    flexDirection: "row-reverse",
  },
  backBtn: {
    padding: spacing[2],
    marginRight: spacing[2],
  },
  backText: {
    fontSize: 24,
    color: colors.gray800,
  },
  logoCard: {
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  logoImage: { width: 170, height: 56 },
  title: {
    ...typography.lg,
    fontWeight: "600",
    color: colors.gray900,
    flex: 1,
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
  },
  rightRTL: {
    flexDirection: "row-reverse",
  },
});

export default Header;
