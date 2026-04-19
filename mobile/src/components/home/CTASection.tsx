/**
 * CTA: luxury image, dark overlay, "Ready to Experience Luxury?", two buttons.
 */
import React from "react";

import { View, Text, ImageBackground, I18nManager, useWindowDimensions, StyleSheet, Platform } from "react-native";

import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button, FadeInView } from "@/components/ui";

const CTA_IMAGE =
  "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=2070&auto=format&fit=crop";

export function CTASection() {
  const router = useRouter();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;
  const isDesktop = width >= 768;
  const horizontalMargin = width < 400 ? 16 : 24;

  return (
    <FadeInView style={[styles.wrap, { minHeight: isDesktop ? 280 : 240, marginHorizontal: horizontalMargin }]}>
      <ImageBackground
        source={{ uri: CTA_IMAGE }}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />
      <View style={styles.overlay} />
      <View style={[styles.sheet, isRTL && styles.sheetRTL]}>
        <View style={[styles.content, isRTL && styles.contentRTL]}>
          <Text style={styles.headline}>{t("home.cta.headline")}</Text>
          <Text style={styles.subheadline}>{t("home.cta.subheadline")}</Text>
          <View style={[styles.buttons, isRTL && styles.buttonsRTL]}>
            <Button
              title={t("home.cta.browse_rooms")}
              onPress={() => router.push("/(tabs)/rooms")}
              variant="primary"
              className="flex-1"
            />
            <Button
              title={t("home.cta.contact_us")}
              onPress={() => router.push("/(tabs)/contact")}
              variant="outline"
              className="flex-1"
            />
          </View>
        </View>
      </View>
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "relative",
    overflow: "hidden",
    borderRadius: 16,
    marginHorizontal: 24,
    marginVertical: 24,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(241, 245, 249, 0.65)",
  },
  sheet: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  sheetRTL: {
    alignItems: "stretch",
  },
  content: {
    backgroundColor: "rgba(255,255,255,0.94)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 28,
    maxWidth: 560,
    width: "100%",
    alignSelf: "center",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 20px 50px -20px rgba(15, 23, 42, 0.15)" }
      : { elevation: 6, shadowColor: "#0f172a", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.12, shadowRadius: 16 }),
  },
  contentRTL: {
    alignItems: "stretch",
  },
  headline: {
    fontSize: 26,
    fontWeight: "800",
    color: "#0f172a",
    textAlign: "center",
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  subheadline: {
    fontSize: 16,
    color: "#475569",
    textAlign: "center",
    marginBottom: 22,
    lineHeight: 24,
  },
  buttons: {
    flexDirection: "row",
    gap: 12,
  },
  buttonsRTL: {
    flexDirection: "row-reverse",
  },
});
