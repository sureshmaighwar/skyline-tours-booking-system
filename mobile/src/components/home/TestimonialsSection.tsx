/**
 * Testimonials: "What Our Guests Say", carousel with 80px guest photo, stars, italic review, arrows + dots.
 */
import React, { useEffect, useRef, useState } from "react";

import {
  View,
  Text,
  ScrollView,
  useWindowDimensions,
  I18nManager,
  Pressable,
  StyleSheet,
  Platform,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

const INTERVAL_MS = 5000;

const TESTIMONIAL_KEYS = [
  { name: "guest1_name", text: "guest1_text", room: "guest1_room" },
  { name: "guest2_name", text: "guest2_text", room: "guest2_room" },
  { name: "guest3_name", text: "guest3_text", room: "guest3_room" },
] as const;

export function TestimonialsSection() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const isRTL = I18nManager.isRTL;

  const padding = width < 400 ? 16 : 24;
  const cardWidth = Math.max(280, width - padding * 2);
  const gap = 16;

  useEffect(() => {
    const id = setInterval(() => {
      setIndex((i) => {
        const next = (i + 1) % 3;
        scrollRef.current?.scrollTo({
          x: isRTL ? (2 - next) * (cardWidth + gap) : next * (cardWidth + gap),
          animated: true,
        });
        return next;
      });
    }, INTERVAL_MS);
    return () => clearInterval(id);
  }, [isRTL, cardWidth, gap]);

  const onScroll = (e: { nativeEvent: { contentOffset: { x: number } } }) => {
    const x = e.nativeEvent.contentOffset.x;
    const i = Math.round(x / (cardWidth + gap));
    setIndex(isRTL ? Math.max(0, 2 - i) : Math.min(2, Math.max(0, i)));
  };

  const goPrev = () => {
    const next = index === 0 ? 2 : index - 1;
    setIndex(next);
    scrollRef.current?.scrollTo({
      x: isRTL ? (2 - next) * (cardWidth + gap) : next * (cardWidth + gap),
      animated: true,
    });
  };

  const goNext = () => {
    const next = (index + 1) % 3;
    setIndex(next);
    scrollRef.current?.scrollTo({
      x: isRTL ? (2 - next) * (cardWidth + gap) : next * (cardWidth + gap),
      animated: true,
    });
  };

  return (
    <View style={[styles.section, isRTL && styles.sectionRTL, { paddingHorizontal: padding }]}>
      <Text style={styles.title}>{t("home.testimonials.title")}</Text>
      <View style={styles.carouselWrap}>
        <Pressable
          onPress={goPrev}
          style={({ pressed }) => [styles.arrow, pressed && styles.arrowPressed]}
          accessibilityLabel="Previous testimonial"
        >
          <MaterialCommunityIcons
            name={isRTL ? "chevron-right" : "chevron-left"}
            size={28}
            color="#1e40af"
          />
        </Pressable>
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled={false}
          snapToInterval={cardWidth + gap}
          snapToAlignment="start"
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScroll}
          contentContainerStyle={styles.scrollContent}
          style={isRTL ? styles.scrollRTL : undefined}
        >
          {TESTIMONIAL_KEYS.map((item, i) => (
            <View key={i} style={[styles.card, { width: cardWidth }]}>
              <View style={[styles.cardHeader, isRTL && styles.cardHeaderRTL]}>
                <View style={styles.avatar}>
                  <MaterialCommunityIcons name="account" size={40} color="#1e40af" />
                </View>
                <View style={[styles.meta, isRTL && styles.metaRTL]}>
                  <Text style={styles.guestName}>{t(`home.testimonials.${item.name}`)}</Text>
                  <View style={[styles.stars, isRTL && styles.starsRTL]}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <MaterialCommunityIcons key={star} name="star" size={16} color="#f59e0b" />
                    ))}
                  </View>
                </View>
              </View>
              <Text style={styles.review} numberOfLines={4}>
                {t(`home.testimonials.${item.text}`)}
              </Text>
              <Text style={styles.roomType}>{t(`home.testimonials.${item.room}`)}</Text>
            </View>
          ))}
        </ScrollView>
        <Pressable
          onPress={goNext}
          style={({ pressed }) => [styles.arrow, pressed && styles.arrowPressed]}
          accessibilityLabel="Next testimonial"
        >
          <MaterialCommunityIcons
            name={isRTL ? "chevron-left" : "chevron-right"}
            size={28}
            color="#1e40af"
          />
        </Pressable>
      </View>
      <View style={[styles.dots, isRTL && styles.dotsRTL]}>
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={[styles.dot, i === index && styles.dotActive]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingVertical: 48,
    maxWidth: "100%",
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderBottomWidth: 1,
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
    marginBottom: 24,
    letterSpacing: -0.3,
  },
  carouselWrap: {
    flexDirection: "row",
    alignItems: "center",
  },
  arrow: {
    padding: 8,
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  arrowPressed: {
    opacity: 0.7,
  },
  scrollContent: {
    paddingHorizontal: 4,
  },
  scrollRTL: {
    writingDirection: "rtl",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    marginHorizontal: 8,
    borderWidth: 1,
    borderColor: "#f3f4f6",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }
      : { elevation: 3, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 }),
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  cardHeaderRTL: {
    flexDirection: "row-reverse",
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(30, 64, 175, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  meta: {
    marginLeft: 16,
    flex: 1,
  },
  metaRTL: {
    marginLeft: 0,
    marginRight: 16,
  },
  guestName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 4,
  },
  stars: {
    flexDirection: "row",
  },
  starsRTL: {
    flexDirection: "row-reverse",
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 16,
  },
  dotsRTL: {
    flexDirection: "row-reverse",
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#cbd5e1",
    marginHorizontal: 4,
  },
  dotActive: {
    backgroundColor: "#1e40af",
  },
  review: {
    fontSize: 15,
    color: "#6b7280",
    fontStyle: "italic",
    lineHeight: 22,
    marginBottom: 8,
  },
  roomType: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1e40af",
  },
});
