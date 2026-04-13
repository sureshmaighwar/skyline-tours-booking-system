/**
 * Rooms listing page header: gradient, title, subtitle, breadcrumb (Home > Rooms).
 */
import React from "react";

import { View, Text, Pressable, I18nManager, StyleSheet } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

export function RoomsPageHeader() {
  const router = useRouter();
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <View style={[styles.breadcrumb, isRTL && styles.breadcrumbRTL]}>
        <Pressable
          onPress={() => router.push("/(tabs)")}
          hitSlop={8}
          style={({ pressed }) => [styles.breadLink, pressed && styles.breadLinkPressed]}
        >
          <Text style={styles.breadText}>{t("rooms.breadcrumb_home")}</Text>
        </Pressable>
        <Text style={styles.breadSep}>›</Text>
        <Text style={styles.breadCurrent}>{t("rooms.breadcrumb_rooms")}</Text>
      </View>
      <Text style={styles.title}>{t("rooms.page_title")}</Text>
      <Text style={styles.subtitle}>{t("rooms.page_subtitle")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingVertical: 40,
    paddingHorizontal: 24,
    backgroundColor: "#1e40af",
  },
  wrapRTL: {
    writingDirection: "rtl",
  },
  breadcrumb: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  breadcrumbRTL: {
    flexDirection: "row-reverse",
  },
  breadLink: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  breadLinkPressed: {
    opacity: 0.8,
  },
  breadText: {
    fontSize: 14,
    color: "rgba(255,255,255,0.9)",
  },
  breadSep: {
    fontSize: 14,
    color: "rgba(255,255,255,0.7)",
    marginHorizontal: 6,
  },
  breadCurrent: {
    fontSize: 14,
    color: "#fff",
    fontWeight: "600",
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#fff",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: "rgba(255,255,255,0.95)",
  },
});
