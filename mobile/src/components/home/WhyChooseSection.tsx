/**
 * Why Choose Stayline: light professional band, soft cards, brand blue accents.
 */
import React from "react";

import { View, Text, useWindowDimensions, I18nManager, StyleSheet, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

const FEATURES: { key: "luxury" | "locations" | "support" | "price"; icon: string }[] = [
  { key: "luxury", icon: "crown-outline" },
  { key: "locations", icon: "map-marker-outline" },
  { key: "support", icon: "headset" },
  { key: "price", icon: "tag-outline" },
];

export function WhyChooseSection() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;
  const padding = width < 400 ? 16 : 24;
  const gap = 16;
  const numCols = width >= 768 ? 2 : 1;
  const cardWidth =
    numCols === 2 ? (width - padding * 2 - gap) / 2 : Math.max(280, width - padding * 2);

  return (
    <View style={[styles.section, isRTL && styles.sectionRTL, { paddingHorizontal: padding }]}>
      <Text style={styles.title}>{t("home.why_choose.title")}</Text>
      <View style={styles.grid}>
        {FEATURES.map(({ key, icon }, index) => (
          <View
            key={key}
            style={[
              styles.card,
              {
                width: cardWidth,
                marginRight: numCols === 2 && !isRTL && index % 2 === 0 ? gap : 0,
                marginLeft: numCols === 2 && isRTL && index % 2 === 0 ? gap : 0,
                marginBottom: gap,
              },
            ]}
          >
            <View style={styles.iconWrap}>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              <MaterialCommunityIcons name={icon as any} size={36} color="#1e40af" />
            </View>
            <Text style={styles.cardTitle}>{t(`home.why_choose.${key}`)}</Text>
            <Text style={styles.cardDesc} numberOfLines={3}>
              {t(`home.why_choose.${key}_desc`)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingVertical: 52,
    backgroundColor: "#ffffff",
    maxWidth: "100%",
    borderTopWidth: 1,
    borderColor: "#f1f5f9",
  },
  sectionRTL: {
    writingDirection: "rtl",
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: "#0f172a",
    textAlign: "center",
    marginBottom: 28,
    letterSpacing: -0.4,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
  },
  card: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 22,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 1px 3px rgba(15,23,42,0.04)" }
      : { elevation: 1, shadowColor: "#94a3b8", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4 }),
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: "rgba(30, 64, 175, 0.08)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0f172a",
    marginBottom: 8,
  },
  cardDesc: {
    fontSize: 14,
    color: "#475569",
    lineHeight: 21,
  },
});
