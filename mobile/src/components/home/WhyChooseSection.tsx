/**
 * Why Choose Stayline: gradient #1e40af to #3b82f6, "The Stayline Experience", 4 feature cards (white 10% opacity).
 */
import React from "react";

import { View, Text, useWindowDimensions, I18nManager, StyleSheet } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

const FEATURES: { key: "luxury" | "locations" | "support" | "price"; icon: string }[] = [
  { key: "luxury", icon: "crown" },
  { key: "locations", icon: "map-marker" },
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
  const cardWidth = numCols === 2
    ? (width - padding * 2 - gap) / 2
    : Math.max(280, width - padding * 2);

  return (
    <View style={[styles.section, isRTL && styles.sectionRTL, { paddingHorizontal: padding }]}>
      <Text style={styles.title}>{t("home.why_choose.title")}</Text>
      <View style={styles.grid}>
        {FEATURES.map(({ key, icon }, index) => (
          <View
            key={key}
            style={[
              styles.card,
              { width: cardWidth, marginRight: numCols === 2 && index % 2 === 0 ? gap : 0, marginBottom: gap },
            ]}
          >
            <View style={styles.iconWrap}>
              <MaterialCommunityIcons name={icon as any} size={48} color="#fff" />
            </View>
            <Text style={styles.cardTitle}>{t(`home.why_choose.${key}`)}</Text>
            <Text style={styles.cardDesc} numberOfLines={2}>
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
    paddingVertical: 48,
    backgroundColor: "#1e40af",
    overflow: "hidden",
    maxWidth: "100%",
  },
  sectionRTL: {
    writingDirection: "rtl",
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#fff",
    textAlign: "center",
    marginBottom: 28,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  card: {
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 16,
    padding: 24,
  },
  iconWrap: {
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#fff",
    marginBottom: 6,
  },
  cardDesc: {
    fontSize: 14,
    color: "rgba(255,255,255,0.9)",
    lineHeight: 20,
  },
});
