/**
 * Room detail page chrome: desktop two-column in document flow (shell scroll owns vertical scroll).
 */
import React from "react";

import { View, Pressable, StyleSheet, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { GuestSurface } from "@/components/guest";
import { colors, surfaces } from "@/components/ui/theme";

export interface RoomDetailLayoutProps {
  isDesktop: boolean;
  isRTL: boolean;
  mainContent: React.ReactNode;
  bookingCard: React.ReactNode;
  onScrollToTop: () => void;
  showScrollTop?: boolean;
}

export function RoomDetailLayout({
  isDesktop,
  isRTL,
  mainContent,
  bookingCard,
  onScrollToTop,
  showScrollTop = false,
}: RoomDetailLayoutProps) {
  const { t } = useTranslation();

  if (isDesktop) {
    return (
      <View style={styles.container}>
        <View style={[styles.desktopRow, isRTL && styles.desktopRowRTL]}>
          <View style={styles.mainColumn}>{mainContent}</View>
          <View style={[styles.sidebar, isRTL && styles.sidebarRTL]}>
            <GuestSurface style={styles.sidebarCard} padding={0}>
              {bookingCard}
            </GuestSurface>
          </View>
        </View>
        {showScrollTop ? (
          <Pressable
            onPress={onScrollToTop}
            style={[styles.scrollTop, styles.scrollTopWeb, isRTL && styles.scrollTopRTL]}
            accessibilityLabel={t("common.scroll_to_top")}
          >
            <MaterialCommunityIcons name="arrow-up" size={24} color={colors.white} />
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.mobileMainInner}>{mainContent}</View>
      {showScrollTop ? (
        <Pressable
          onPress={onScrollToTop}
          style={[
            styles.scrollTop,
            Platform.OS === "web" ? styles.scrollTopWeb : styles.scrollTopNative,
            isRTL && styles.scrollTopRTL,
          ]}
          accessibilityLabel={t("common.scroll_to_top")}
        >
          <MaterialCommunityIcons name="arrow-up" size={24} color={colors.white} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    backgroundColor: surfaces.page,
  },
  desktopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxWidth: 1680,
    alignSelf: "center",
    width: "100%",
  },
  desktopRowRTL: { flexDirection: "row-reverse" },
  mainColumn: {
    flex: 1,
    minWidth: 0,
    maxWidth: 980,
    width: "100%",
    alignSelf: "stretch",
  },
  mobileMainInner: { width: "100%" },
  sidebar: {
    width: 380,
    alignSelf: "flex-start",
    paddingTop: 8,
    paddingBottom: 24,
    flexShrink: 0,
  },
  sidebarRTL: {},
  sidebarCard: {
    position: "sticky" as object,
    top: 88,
    overflow: "visible" as object,
  },
  scrollTop: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryDark,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 40,
    ...(Platform.OS === "web"
      ? {
          position: "fixed" as object,
          bottom: 24,
          right: 16,
          boxShadow: "0 10px 28px rgba(30, 58, 138, 0.35)",
          cursor: "pointer",
        }
      : { position: "absolute", bottom: 24, right: 16, elevation: 6 }),
  },
  scrollTopWeb: {},
  scrollTopNative: {},
  scrollTopRTL: {
    right: undefined,
    left: 16,
  },
});
