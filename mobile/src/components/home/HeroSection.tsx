/**
 * Hero: full-screen image, gradient overlay, Stayline logo, headline, subheadline, floating search card.
 * Professional luxury hotel style. Responsive typography (48px desktop / 32px mobile).
 */
import React, { useState, useCallback } from "react";

import {
  View,
  Text,
  ImageBackground,
  Image,
  I18nManager,
  Pressable,
  useWindowDimensions,
  StyleSheet,
  Platform,
} from "react-native";

import { addDays } from "date-fns";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button, DatePicker, FadeInViewDelayed, SlideUpViewDelayed } from "@/components/ui";

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?q=80&w=2070&auto=format&fit=crop";
const BRAND_LOGO = require("../../../assets/images/logo.png");

export function HeroSection() {
  const router = useRouter();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [checkIn, setCheckIn] = useState<Date>(() => new Date());
  const [checkOut, setCheckOut] = useState<Date>(() => addDays(new Date(), 1));
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const isRTL = I18nManager.isRTL;

  const isDesktop = width >= 768;
  const isNarrow = width < 380;
  const headlineSize = isDesktop ? 36 : 28;
  const subheadlineSize = isDesktop ? 18 : 16;
  const contentPadding = isNarrow ? 16 : 24;
  const searchCardPadding = isNarrow ? 16 : 24;

  const handleCheckInChange = useCallback((date: Date) => {
    setCheckIn(date);
    setCheckOut((prev) => {
      const minOut = addDays(date, 1);
      return prev <= date || prev < minOut ? minOut : prev;
    });
  }, []);

  const handleSearch = () => {
    router.push("/(tabs)/rooms");
  };

  return (
    <View style={[styles.hero, { minHeight: isDesktop ? 560 : 500 }]}>
      <ImageBackground
        source={{ uri: HERO_IMAGE }}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />
      {/* Gradient: dark top to transparent bottom */}
      <View style={styles.gradient} />
      <View style={[styles.content, isRTL && styles.contentRTL, { paddingHorizontal: contentPadding }]}>
        {/* Logo */}
        <View style={[styles.logoRow, isRTL && styles.logoRowRTL]}>
          <View style={styles.logoCard}>
            <Image source={BRAND_LOGO} style={styles.logoImage} resizeMode="cover" />
          </View>
        </View>
        {/* Headline */}
        <FadeInViewDelayed delayMs={200}>
          <Text style={[styles.headline, { fontSize: headlineSize }]}>
            {t("home.hero.headline")}
          </Text>
        </FadeInViewDelayed>
        {/* Subheadline */}
        <FadeInViewDelayed delayMs={400}>
          <Text style={[styles.subheadline, { fontSize: subheadlineSize }]}>
            {t("home.hero.subheadline")}
          </Text>
        </FadeInViewDelayed>
        {/* Search widget - floating card */}
        <SlideUpViewDelayed delayMs={600} style={[styles.searchCard, { padding: searchCardPadding, alignSelf: "center", width: "100%", maxWidth: "100%" }]}>
          <DatePicker
            label={t("booking.check_in")}
            value={checkIn}
            onChange={handleCheckInChange}
            minimumDate={new Date()}
          />
          <DatePicker
            label={t("booking.check_out")}
            value={checkOut}
            onChange={setCheckOut}
            minimumDate={addDays(checkIn, 1)}
          />
          <View style={[styles.guestsRow, isRTL && styles.guestsRowRTL, isNarrow && styles.guestsRowStack]}>
            <View style={styles.guestsBlock}>
              <Text style={styles.guestsLabel}>{t("booking.adults")}</Text>
              <View style={[styles.stepper, isRTL && styles.stepperRTL]}>
                <Pressable
                  onPress={() => setAdults((n) => Math.max(0, n - 1))}
                  style={({ pressed }) => [styles.stepperBtn, pressed && styles.stepperBtnPressed]}
                >
                  <Text style={styles.stepperText}>−</Text>
                </Pressable>
                <Text style={styles.stepperValue}>{adults}</Text>
                <Pressable
                  onPress={() => setAdults((n) => n + 1)}
                  style={({ pressed }) => [styles.stepperBtn, pressed && styles.stepperBtnPressed]}
                >
                  <Text style={styles.stepperText}>+</Text>
                </Pressable>
              </View>
            </View>
            <View style={styles.guestsBlock}>
              <Text style={styles.guestsLabel}>{t("booking.children")}</Text>
              <View style={[styles.stepper, isRTL && styles.stepperRTL]}>
                <Pressable
                  onPress={() => setChildren((n) => Math.max(0, n - 1))}
                  style={({ pressed }) => [styles.stepperBtn, pressed && styles.stepperBtnPressed]}
                >
                  <Text style={styles.stepperText}>−</Text>
                </Pressable>
                <Text style={styles.stepperValue}>{children}</Text>
                <Pressable
                  onPress={() => setChildren((n) => n + 1)}
                  style={({ pressed }) => [styles.stepperBtn, pressed && styles.stepperBtnPressed]}
                >
                  <Text style={styles.stepperText}>+</Text>
                </Pressable>
              </View>
            </View>
          </View>
          <Button
            title={t("home.hero.search")}
            onPress={handleSearch}
            variant="primary"
            className="w-full"
            accessibilityLabel={t("home.hero.search")}
          />
        </SlideUpViewDelayed>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    position: "relative",
    overflow: "hidden",
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  gradient: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(30, 64, 175, 0.72)",
  },
  content: {
    position: "relative",
    paddingTop: 48,
    paddingBottom: 32,
    maxWidth: "100%",
  },
  contentRTL: {
    flexDirection: "column",
    alignItems: "flex-end",
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  logoRowRTL: {
    flexDirection: "row-reverse",
  },
  logoCard: {
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(30,64,175,0.18)",
    paddingHorizontal: 14,
    paddingVertical: 10,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 10px 28px rgba(0,0,0,0.20)" }
      : { elevation: 9, shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 16 }),
  },
  logoImage: {
    width: 360,
    height: 128,
  },
  headline: {
    fontWeight: "700",
    color: "#fff",
    textAlign: "center",
    marginBottom: 8,
    ...(Platform.OS === "web"
      ? { textShadow: "0 1px 3px rgba(0,0,0,0.4)" }
      : { textShadowColor: "rgba(0,0,0,0.4)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 }),
  },
  subheadline: {
    color: "rgba(255,255,255,0.9)",
    textAlign: "center",
    marginBottom: 28,
  },
  searchCard: {
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 16,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)" }
      : { shadowColor: "#000", shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.1, shadowRadius: 15, elevation: 10 }),
  },
  guestsRow: {
    flexDirection: "row",
    gap: 16,
    marginBottom: 20,
  },
  guestsRowRTL: {
    flexDirection: "row-reverse",
  },
  guestsRowStack: {
    flexDirection: "column",
  },
  guestsBlock: {
    flex: 1,
  },
  guestsLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: "#374151",
    marginBottom: 6,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
  },
  stepperRTL: {
    flexDirection: "row-reverse",
  },
  stepperBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  stepperBtnPressed: {
    opacity: 0.7,
  },
  stepperText: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e40af",
  },
  stepperValue: {
    flex: 1,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "600",
    color: "#111827",
  },
});
