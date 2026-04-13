/**
 * CTA: luxury image, dark overlay, "Ready to Experience Luxury?", two buttons.
 */
import React from "react";

import { View, Text, ImageBackground, I18nManager, useWindowDimensions, StyleSheet } from "react-native";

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
      <View style={[styles.content, isRTL && styles.contentRTL]}>
        <Text style={styles.headline}>{t("home.cta.headline")}</Text>
        <Text style={styles.subheadline}>{t("home.cta.subheadline")}</Text>
        <View style={[styles.buttons, isRTL && styles.buttonsRTL]}>
          <Button
            title={t("home.cta.browse_rooms")}
            onPress={() => router.push("/(tabs)/rooms")}
            variant="primary"
            className="flex-1"
            textClassName="text-white"
          />
          <Button
            title={t("home.cta.contact_us")}
            onPress={() => router.push("/(tabs)/contact")}
            variant="outline"
            className="flex-1 border-white"
            textClassName="text-white"
          />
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
    backgroundColor: "rgba(30, 64, 175, 0.8)",
  },
  content: {
    position: "relative",
    padding: 32,
    flex: 1,
    justifyContent: "center",
    maxWidth: "100%",
  },
  contentRTL: {
    alignItems: "flex-end",
  },
  headline: {
    fontSize: 28,
    fontWeight: "700",
    color: "#fff",
    textAlign: "center",
    marginBottom: 8,
  },
  subheadline: {
    fontSize: 17,
    color: "rgba(255,255,255,0.95)",
    textAlign: "center",
    marginBottom: 24,
  },
  buttons: {
    flexDirection: "row",
    gap: 12,
  },
  buttonsRTL: {
    flexDirection: "row-reverse",
  },
});
