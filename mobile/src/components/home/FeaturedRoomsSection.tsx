/**
 * Featured rooms (max 6): light professional UI, horizontal carousel like testimonials —
 * arrows, snap scroll, auto-advance, dots.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  View,
  Text,
  ScrollView,
  useWindowDimensions,
  I18nManager,
  StyleSheet,
  Pressable,
  Platform,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useReducedMotion } from "react-native-reanimated";

import { RoomCard, Button } from "@/components/ui";
import type { Room } from "@/shared";
import { getErrorMessage } from "@/utils/errorHandler";

const MAX_ROOMS = 6;
const AUTO_MS = 5500;
const GAP = 16;
const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=1200&q=80";

export interface FeaturedRoomsSectionProps {
  rooms: Room[];
  isLoading?: boolean;
  /** When the featured query failed, pass the error so the message is not always "network". */
  fetchError?: unknown;
  onRetry?: () => void;
}

export function FeaturedRoomsSection({ rooms, isLoading, fetchError, onRetry }: FeaturedRoomsSectionProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const isRTL = I18nManager.isRTL;
  const reduceMotion = useReducedMotion();

  const padding = width < 400 ? 16 : width < 768 ? 20 : 28;
  const displayRooms = useMemo(() => rooms.slice(0, MAX_ROOMS), [rooms]);
  const n = displayRooms.length;

  /** Card width: room for arrows (testimonials-style); comfortable horizontal tiles. */
  const cardWidth = Math.min(360, Math.max(260, width - padding * 2 - 88));
  const step = cardWidth + GAP;
  const imageHeight = Math.min(210, Math.max(168, Math.round(cardWidth * 0.55)));

  const [index, setIndex] = useState(0);

  const scrollToIndex = useCallback(
    (i: number) => {
      const clamped = Math.max(0, Math.min(n - 1, i));
      const x = isRTL ? (n - 1 - clamped) * step : clamped * step;
      scrollRef.current?.scrollTo({ x, animated: true });
      setIndex(clamped);
    },
    [isRTL, n, step]
  );

  useEffect(() => {
    if (n <= 1 || reduceMotion) return;
    const id = setInterval(() => {
      setIndex((prev) => {
        const next = (prev + 1) % n;
        const x = isRTL ? (n - 1 - next) * step : next * step;
        scrollRef.current?.scrollTo({ x, animated: true });
        return next;
      });
    }, AUTO_MS);
    return () => clearInterval(id);
  }, [n, isRTL, step, reduceMotion]);

  const onScrollEnd = (e: { nativeEvent: { contentOffset: { x: number } } }) => {
    const x = e.nativeEvent.contentOffset.x;
    const i = Math.round(x / step);
    const logical = isRTL ? Math.max(0, n - 1 - i) : Math.min(n - 1, Math.max(0, i));
    setIndex(logical);
  };

  const goPrev = () => scrollToIndex(index === 0 ? n - 1 : index - 1);
  const goNext = () => scrollToIndex((index + 1) % n);

  if (isLoading) {
    return (
      <View style={[styles.section, { paddingHorizontal: padding }]}>
        <View style={styles.headerBlock}>
          <View style={styles.skelLineSm} />
          <View style={styles.skelLineLg} />
          <View style={styles.skelLineMd} />
        </View>
        <View style={[styles.skelCard, { width: cardWidth, alignSelf: "center" }]} />
      </View>
    );
  }

  if (n === 0 && onRetry) {
    const msg = fetchError != null ? getErrorMessage(fetchError) : t("errors.network_error");
    return (
      <View style={[styles.section, { paddingHorizontal: padding }]}>
        <Text style={styles.muted}>{msg}</Text>
        <Button title={t("common.retry")} onPress={onRetry} variant="outline" size="sm" />
      </View>
    );
  }

  if (n === 0) {
    return null;
  }

  return (
    <View style={[styles.section, styles.sectionElevated, isRTL && styles.sectionRTL, { paddingHorizontal: padding }]}>
      <View style={styles.headerBlock}>
        <Text style={styles.eyebrow}>
          {t("home.featured.eyebrow", { defaultValue: "Curated for you" })}
        </Text>
        <Text style={styles.title}>{t("home.featured.title")}</Text>
        <Text style={styles.subtitle}>
          {t("home.featured.subtitle", {
            defaultValue: "Swipe or use arrows — featured rooms update automatically.",
          })}
        </Text>
      </View>

      <View style={styles.carouselWrap}>
        <Pressable
          onPress={goPrev}
          style={({ pressed }) => [styles.arrow, pressed && styles.arrowPressed]}
          accessibilityLabel="Previous rooms"
        >
          <MaterialCommunityIcons
            name={isRTL ? "chevron-right" : "chevron-left"}
            size={26}
            color="#1e40af"
          />
        </Pressable>

        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled={false}
          snapToInterval={step}
          snapToAlignment="start"
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScrollEnd}
          contentContainerStyle={[styles.scrollContent, { paddingHorizontal: 4 }]}
          style={isRTL ? styles.scrollRTL : undefined}
        >
          {displayRooms.map((item) => (
            <View key={item.id} style={{ width: cardWidth, marginHorizontal: GAP / 2 }}>
              <RoomCard
                room={item}
                variant="grid"
                cardWidth={cardWidth}
                imageHeight={imageHeight}
                featuredPlaceholderUri={FALLBACK_IMAGE}
              />
            </View>
          ))}
        </ScrollView>

        <Pressable
          onPress={goNext}
          style={({ pressed }) => [styles.arrow, pressed && styles.arrowPressed]}
          accessibilityLabel="Next rooms"
        >
          <MaterialCommunityIcons
            name={isRTL ? "chevron-left" : "chevron-right"}
            size={26}
            color="#1e40af"
          />
        </Pressable>
      </View>

      <View style={[styles.dots, isRTL && styles.dotsRTL]}>
        {displayRooms.map((_, i) => (
          <Pressable key={i} onPress={() => scrollToIndex(i)} accessibilityRole="button">
            <View style={[styles.dot, i === index && styles.dotActive]} />
          </Pressable>
        ))}
      </View>

      <View style={styles.ctaWrap}>
        <Button
          title={t("home.featured.view_all")}
          onPress={() => router.push("/(tabs)/rooms")}
          variant="primary"
          style={{ alignSelf: "center", minWidth: 220 }}
          accessibilityLabel={t("home.featured.view_all")}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingTop: 44,
    paddingBottom: 48,
    maxWidth: "100%",
    backgroundColor: "#f8fafc",
  },
  sectionElevated: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web"
      ? { boxShadow: "inset 0 1px 0 rgba(255,255,255,0.9)" }
      : {}),
  },
  sectionRTL: {
    writingDirection: "rtl",
  },
  headerBlock: {
    marginBottom: 22,
    alignItems: "center",
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 2.2,
    textTransform: "uppercase",
    color: "#64748b",
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: "#0f172a",
    textAlign: "center",
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: "#64748b",
    textAlign: "center",
    maxWidth: 520,
    paddingHorizontal: 8,
  },
  carouselWrap: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  arrow: {
    justifyContent: "center",
    alignItems: "center",
    minWidth: 44,
    minHeight: 44,
    alignSelf: "center",
    borderRadius: 12,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 1px 3px rgba(15,23,42,0.06)" }
      : { elevation: 2, shadowColor: "#64748b", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.12, shadowRadius: 3 }),
  },
  arrowPressed: {
    opacity: 0.85,
    backgroundColor: "#f1f5f9",
  },
  scrollContent: {
    flexGrow: 1,
  },
  scrollRTL: {
    writingDirection: "rtl",
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 18,
    gap: 8,
  },
  dotsRTL: {
    flexDirection: "row-reverse",
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#cbd5e1",
  },
  dotActive: {
    width: 22,
    backgroundColor: "#1e40af",
  },
  ctaWrap: {
    marginTop: 24,
    alignItems: "center",
  },
  muted: {
    color: "#64748b",
    marginBottom: 12,
    textAlign: "center",
  },
  skelLineSm: {
    height: 12,
    width: 100,
    backgroundColor: "#e2e8f0",
    borderRadius: 6,
    marginBottom: 12,
  },
  skelLineLg: {
    height: 32,
    width: 260,
    backgroundColor: "#e2e8f0",
    borderRadius: 8,
    marginBottom: 10,
  },
  skelLineMd: {
    height: 14,
    width: 200,
    backgroundColor: "#f1f5f9",
    borderRadius: 6,
  },
  skelCard: {
    height: 380,
    backgroundColor: "#f1f5f9",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginTop: 16,
  },
  singleWrap: {
    width: "100%",
    alignItems: "center",
  },
});
