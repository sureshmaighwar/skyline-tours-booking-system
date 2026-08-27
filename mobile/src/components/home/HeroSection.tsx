/**
 * Hero: immersive gradient, soft motion orbs, Stayline branding, glass-style search card.
 * Search syncs to rooms filter store then navigates to /(tabs)/rooms.
 */
import React, { useState, useCallback, useEffect } from "react";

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

import { addDays, format } from "date-fns";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { Button, DatePicker, FadeInViewDelayed, SlideUpViewDelayed } from "@/components/ui";
import { brandLogoHorizontal } from "@/constants/brandAssets";
import { useRoomsFiltersStore } from "@/store/roomsStore";

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?q=80&w=2070&auto=format&fit=crop";

function HeroAmbientOrbs() {
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [pulse]);

  const orbA = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.2, 0.42]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [1, 1.08]) }],
  }));
  const orbB = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.35, 0.18]),
    transform: [{ translateX: interpolate(pulse.value, [0, 1], [0, 18]) }],
  }));

  return (
    <>
      <Animated.View style={[styles.orb, styles.orbLeft, orbA]} pointerEvents="none" />
      <Animated.View style={[styles.orb, styles.orbRight, orbB]} pointerEvents="none" />
    </>
  );
}

export function HeroSection() {
  const router = useRouter();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [checkIn, setCheckIn] = useState<Date>(() => new Date());
  const [checkOut, setCheckOut] = useState<Date>(() => addDays(new Date(), 1));
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const isRTL = I18nManager.isRTL;

  const setCheckInStore = useRoomsFiltersStore((s) => s.setCheckIn);
  const setCheckOutStore = useRoomsFiltersStore((s) => s.setCheckOut);
  const setAdultsStore = useRoomsFiltersStore((s) => s.setAdults);
  const setChildrenStore = useRoomsFiltersStore((s) => s.setChildren);

  const isDesktop = width >= 768;
  const isNarrow = width < 380;
  const headlineSize = isDesktop ? 40 : 28;
  const subheadlineSize = isDesktop ? 19 : 16;
  const contentPadding = isNarrow ? 16 : 24;
  const searchCardPadding = isNarrow ? 16 : 22;

  const handleCheckInChange = useCallback((date: Date) => {
    setCheckIn(date);
    setCheckOut((prev) => {
      const minOut = addDays(date, 1);
      return prev <= date || prev < minOut ? minOut : prev;
    });
  }, []);

  const handleSearch = () => {
    const a = Math.max(1, adults);
    setCheckInStore(format(checkIn, "yyyy-MM-dd"));
    setCheckOutStore(format(checkOut, "yyyy-MM-dd"));
    setAdultsStore(a);
    setChildrenStore(children);
    router.push("/(tabs)/rooms");
  };

  return (
    <View style={[styles.hero, { minHeight: isDesktop ? 580 : 520 }]}>
      <ImageBackground
        source={{ uri: HERO_IMAGE }}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />
      <View style={styles.gradientBase} />
      <View style={styles.gradientVignette} />
      <HeroAmbientOrbs />

      <View style={[styles.content, isRTL && styles.contentRTL, { paddingHorizontal: contentPadding }]}>
        <FadeInViewDelayed delayMs={120}>
          <Text style={styles.eyebrow} accessibilityRole="text">
            {t("home.hero.eyebrow", { defaultValue: "Stayline · Luxury stays" })}
          </Text>
        </FadeInViewDelayed>

        <View style={[styles.logoRow, isRTL && styles.logoRowRTL]}>
          <View style={styles.logoCard}>
            <Image source={brandLogoHorizontal} style={styles.logoImage} resizeMode="contain" />
          </View>
        </View>

        <FadeInViewDelayed delayMs={220}>
          <Text style={[styles.headline, { fontSize: headlineSize }]}>{t("home.hero.headline")}</Text>
        </FadeInViewDelayed>
        <FadeInViewDelayed delayMs={380}>
          <Text style={[styles.subheadline, { fontSize: subheadlineSize }]}>{t("home.hero.subheadline")}</Text>
        </FadeInViewDelayed>

        <SlideUpViewDelayed
          delayMs={520}
          style={[
            styles.searchCard,
            {
              padding: searchCardPadding,
              alignSelf: "center",
              width: "100%",
              maxWidth: 560,
            },
          ]}
        >
          <View style={styles.searchAccent} pointerEvents="none" accessible={false} />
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
                  onPress={() => setAdults((n) => Math.max(1, n - 1))}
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
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  gradientBase: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15, 23, 42, 0.38)",
  },
  gradientVignette: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(30, 64, 175, 0.28)",
  },
  orb: {
    position: "absolute",
    borderRadius: 999,
    backgroundColor: "#93c5fd",
  },
  orbLeft: {
    width: 220,
    height: 220,
    top: "12%",
    left: "-8%",
    opacity: 0.35,
  },
  orbRight: {
    width: 160,
    height: 160,
    bottom: "18%",
    right: "-5%",
    backgroundColor: "#c4b5fd",
  },
  content: {
    position: "relative",
    paddingTop: 40,
    paddingBottom: 36,
    maxWidth: "100%",
  },
  contentRTL: {
    flexDirection: "column",
    alignItems: "flex-end",
  },
  eyebrow: {
    textAlign: "center",
    color: "rgba(255,255,255,0.88)",
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 2.2,
    textTransform: "uppercase",
    marginBottom: 12,
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  logoRowRTL: {
    flexDirection: "row-reverse",
  },
  logoCard: {
    backgroundColor: "rgba(255,255,255,0.97)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.65)",
    paddingHorizontal: 16,
    paddingVertical: 12,
    ...(Platform.OS === "web"
      ? {
          boxShadow:
            "0 4px 6px rgba(0,0,0,0.08), 0 24px 48px rgba(30, 64, 175, 0.22), inset 0 1px 0 rgba(255,255,255,0.9)",
        }
      : { elevation: 12, shadowColor: "#1e3a8a", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.25, shadowRadius: 24 }),
  },
  logoImage: {
    width: 320,
    height: 100,
    maxWidth: "100%",
  },
  headline: {
    fontWeight: "800",
    color: "#fff",
    textAlign: "center",
    marginBottom: 10,
    letterSpacing: -0.5,
    ...(Platform.OS === "web"
      ? { textShadow: "0 2px 24px rgba(0,0,0,0.35)" }
      : { textShadowColor: "rgba(0,0,0,0.35)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 16 }),
  },
  subheadline: {
    color: "rgba(255,255,255,0.92)",
    textAlign: "center",
    marginBottom: 26,
    lineHeight: 26,
  },
  searchCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? {
          boxShadow:
            "0 0 0 1px rgba(30,64,175,0.06), 0 25px 50px -12px rgba(15, 23, 42, 0.35), 0 12px 24px -8px rgba(30, 64, 175, 0.2)",
        }
      : { shadowColor: "#0f172a", shadowOffset: { width: 0, height: 16 }, shadowOpacity: 0.2, shadowRadius: 24, elevation: 16 }),
  },
  searchAccent: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: "#1e40af",
    opacity: 0.9,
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
    fontWeight: "600",
    color: "#374151",
    marginBottom: 6,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    backgroundColor: "#fafafa",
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
    opacity: 0.72,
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
