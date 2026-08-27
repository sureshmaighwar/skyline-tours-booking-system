/**
 * Amenities: light gray bg, "World-Class Amenities", grid of cards (icon 48px, title, description).
 * 4 columns desktop, 2 mobile.
 */
import React from "react";

import { View, Text, useWindowDimensions, I18nManager, StyleSheet, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { FadeInView } from "@/components/ui";

const AMENITIES: { key: string; icon: string; descKey: string }[] = [
  { key: "wifi", icon: "wifi", descKey: "home.amenities.desc_wifi" },
  { key: "ac", icon: "air-conditioner", descKey: "home.amenities.desc_ac" },
  { key: "tv", icon: "television", descKey: "home.amenities.desc_tv" },
  { key: "security", icon: "shield-check", descKey: "home.amenities.desc_security" },
  { key: "housekeeping", icon: "broom", descKey: "home.amenities.desc_housekeeping" },
  { key: "parking", icon: "parking", descKey: "home.amenities.desc_parking" },
  { key: "gym", icon: "dumbbell", descKey: "home.amenities.desc_gym" },
  { key: "pool", icon: "pool", descKey: "home.amenities.desc_pool" },
];

export function AmenitiesSection() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;
  const numColumns = width >= 768 ? 4 : 2;
  const padding = width < 400 ? 16 : 24;
  const gap = 12;
  const cardWidth = Math.max(140, (width - padding * 2 - gap * (numColumns - 1)) / numColumns);

  return (
    <FadeInView style={[styles.section, isRTL && styles.sectionRTL, { paddingHorizontal: padding }]}>
      <Text style={styles.title}>{t("home.amenities.title")}</Text>
      <View style={[styles.grid, { flexDirection: "row", flexWrap: "wrap" }]}>
        {AMENITIES.map((item, index) => (
          <View
            key={item.key}
            style={[
              styles.card,
              {
                width: cardWidth,
                marginRight: !isRTL && index % numColumns !== numColumns - 1 ? gap : 0,
                marginLeft: isRTL && index % numColumns !== numColumns - 1 ? gap : 0,
                marginBottom: gap,
              },
            ]}
          >
            <View style={styles.iconWrap}>
              <MaterialCommunityIcons
                name={item.icon as any}
                size={48}
                color="#1e40af"
              />
            </View>
            <Text style={styles.cardTitle}>{t(`amenities.${item.key}`)}</Text>
            <Text style={styles.cardDesc} numberOfLines={2}>
              {t(item.descKey)}
            </Text>
          </View>
        ))}
      </View>
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  section: {
    backgroundColor: "#fafbfc",
    paddingTop: 52,
    paddingBottom: 52,
    maxWidth: "100%",
  },
  sectionRTL: {
    writingDirection: "rtl",
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: "#0f172a",
    textAlign: "center",
    marginBottom: 32,
    letterSpacing: -0.3,
  },
  grid: {
    justifyContent: "space-between",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 24,
    minHeight: 160,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }
      : { elevation: 3, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 }),
  },
  iconWrap: {
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0f172a",
    marginBottom: 6,
  },
  cardDesc: {
    fontSize: 14,
    color: "#475569",
    lineHeight: 20,
  },
});
