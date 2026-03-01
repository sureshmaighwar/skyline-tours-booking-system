/**
 * Header: logo, title, optional back button, right actions (notifications, settings).
 */
import React from "react";
import { View, Text, Pressable, StyleSheet, ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { colors, spacing, typography } from "./theme";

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

  const handleBack = () => {
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
  };

  return (
    <View style={[styles.header, style]} accessibilityRole="header">
      <View style={styles.left}>
        {showBack ? (
          <Pressable
            onPress={handleBack}
            hitSlop={12}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Text style={styles.backText}>←</Text>
          </Pressable>
        ) : null}
        {logo && !title ? (
          <Text style={styles.logo}>Skyline Tours</Text>
        ) : title ? (
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        ) : null}
      </View>
      {rightActions ? (
        <View style={styles.right}>{rightActions}</View>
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
  backBtn: {
    padding: spacing[2],
    marginRight: spacing[2],
  },
  backText: {
    fontSize: 24,
    color: colors.gray800,
  },
  logo: {
    ...typography.lg,
    fontWeight: "700",
    color: colors.primary,
  },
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
});

export default Header;
