import React, { useCallback } from "react";

import { View, Text, Pressable, I18nManager, StyleSheet, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { colors, radius, spacing, typography } from "@/components/ui/theme";

export interface GuestBreadcrumbItem {
  label: string;
  href?: string;
}

export interface GuestBreadcrumbBarProps {
  items: GuestBreadcrumbItem[];
  showBack?: boolean;
  backLabel?: string;
  backHref?: string;
}

export function GuestBreadcrumbBar({
  items,
  showBack = true,
  backLabel,
  backHref = "/(tabs)/rooms",
}: GuestBreadcrumbBarProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const backText = backLabel ?? t("nav.back_to_rooms", { defaultValue: "Back" });

  const handleBack = useCallback(() => {
    try {
      if (router.canGoBack()) router.back();
      else router.replace(backHref as any);
    } catch {
      router.replace(backHref as any);
    }
  }, [router, backHref]);

  if (!showBack && items.length === 0) return null;

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      {showBack ? (
        <Pressable
          onPress={handleBack}
          style={({ pressed, hovered }) => [
            styles.backPill,
            (pressed || (Platform.OS === "web" && hovered)) && styles.backPillPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={backText}
        >
          <MaterialCommunityIcons
            name={isRTL ? "chevron-right" : "chevron-left"}
            size={22}
            color={colors.primary}
          />
          <Text style={styles.backText} numberOfLines={1}>
            {backText}
          </Text>
        </Pressable>
      ) : null}

      {items.length > 0 ? (
        <View style={[styles.trail, isRTL && styles.trailRTL]} accessibilityRole="text">
          {items.map((item, i) => (
            <React.Fragment key={`${item.label}-${i}`}>
              {i > 0 ? (
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={16}
                  color={colors.gray400}
                  style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
                />
              ) : null}
              {item.href && i < items.length - 1 ? (
                <Pressable onPress={() => router.push(item.href as any)} hitSlop={6}>
                  <Text style={styles.trailLink} numberOfLines={1}>
                    {item.label}
                  </Text>
                </Pressable>
              ) : (
                <Text
                  style={[styles.trailCurrent, i === items.length - 1 && styles.trailLast]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              )}
            </React.Fragment>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing[3],
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[4],
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    minHeight: 44,
    ...(Platform.OS === "web"
      ? ({ position: "sticky", top: 0, zIndex: 30 } as object)
      : {}),
  },
  wrapRTL: {
    flexDirection: "row-reverse",
  },
  backPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: "rgba(30, 64, 175, 0.08)",
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 44,
    maxWidth: "45%",
  },
  backPillPressed: {
    opacity: 0.88,
    backgroundColor: "rgba(30, 64, 175, 0.12)",
  },
  backText: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.primary,
    flexShrink: 1,
  },
  trail: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 4,
    minWidth: 0,
  },
  trailRTL: {
    flexDirection: "row-reverse",
  },
  trailLink: {
    ...typography.sm,
    fontWeight: "600",
    color: colors.gray600,
  },
  trailCurrent: {
    ...typography.sm,
    fontWeight: "600",
    color: colors.gray600,
  },
  trailLast: {
    fontWeight: "800",
    color: colors.gray900,
  },
});
