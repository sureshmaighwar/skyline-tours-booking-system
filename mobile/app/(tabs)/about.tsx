/**
 * About Stayline: hero, our story, why choose us, properties, team, stats, testimonials, CTA.
 * Professional section cards + animations. RTL support, all text via t().
 */
import React from "react";

import {
  View,
  Text,
  ScrollView,
  ImageBackground,
  I18nManager,
  Platform,
  StyleSheet,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { Button, FadeInView, SlideUpViewDelayed } from "@/components/ui";
import { staggerDelay } from "@/utils/animations";

const HERO_IMAGE = "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=2070&auto=format&fit=crop";

const WHY_KEYS = [
  "quality",
  "locations",
  "service",
  "price_guarantee",
  "support",
  "security",
] as const;
const WHY_ICONS: Record<(typeof WHY_KEYS)[number], string> = {
  quality: "shield-check",
  locations: "map-marker",
  service: "star",
  price_guarantee: "tag-outline",
  support: "headset",
  security: "lock",
};

const STAT_KEYS = ["rooms", "guests", "years", "countries"] as const;
const STAT_ICONS: Record<(typeof STAT_KEYS)[number], string> = {
  rooms: "bed-king",
  guests: "account-group",
  years: "calendar-star",
  countries: "earth",
};

const STAT_VALUES = { rooms: "50+", guests: "10k+", years: "5+", countries: "12" };

const TEAM = [
  { name: "Alex Morgan", role: "General Manager" },
  { name: "Jordan Lee", role: "Guest Experience" },
  { name: "Sam Taylor", role: "Operations" },
];

export default function AboutScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isRTL = I18nManager.isRTL;
  const rowStyle = isRTL ? { flexDirection: "row-reverse" as const } : undefined;
  const textAlign = isRTL ? "right" : "left";

  return (
    <View style={styles.page}>
      <Header title={t("about.title")} />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={true}
      >
        {/* Hero */}
        <FadeInView style={styles.hero}>
          <ImageBackground
            source={{ uri: HERO_IMAGE }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
          <View style={styles.heroOverlay} />
          <View style={styles.heroBadge}>
            <MaterialCommunityIcons name="information-outline" size={32} color="#fff" />
          </View>
          <Text style={styles.heroTitle}>{t("about.title")}</Text>
          <Text style={styles.heroSubtitle}>{t("about.subtitle")}</Text>
        </FadeInView>

        {/* Our Story */}
        <SlideUpViewDelayed delayMs={0}>
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconWrap}>
                <MaterialCommunityIcons name="book-open-page-variant" size={26} color="#1e40af" />
              </View>
              <Text style={[styles.sectionTitle, { textAlign: textAlign as "left" }]}>{t("about.our_story")}</Text>
            </View>
            <View style={[styles.storyRow, rowStyle]}>
              <MaterialCommunityIcons name="bullseye-arrow" size={20} color="#1e40af" style={[styles.storyIcon, isRTL && styles.storyIconRTL]} />
              <Text style={[styles.storyText, { textAlign }]}>
                <Text style={styles.storyLabel}>{t("about.mission")}: </Text>
                Delivering exceptional stays with luxury rooms, suites and apartments.
              </Text>
            </View>
            <View style={[styles.storyRow, rowStyle]}>
              <MaterialCommunityIcons name="eye-outline" size={20} color="#1e40af" style={[styles.storyIcon, isRTL && styles.storyIconRTL]} />
              <Text style={[styles.storyText, { textAlign }]}>
                <Text style={styles.storyLabel}>{t("about.vision")}: </Text>
                To be the preferred choice for travelers seeking comfort and style.
              </Text>
            </View>
            <View style={[styles.storyRow, rowStyle]}>
              <MaterialCommunityIcons name="heart-outline" size={20} color="#1e40af" style={[styles.storyIcon, isRTL && styles.storyIconRTL]} />
              <Text style={[styles.storyText, { textAlign }]}>
                <Text style={styles.storyLabel}>{t("about.values")}: </Text>
                Quality, integrity, and guest-first service.
              </Text>
            </View>
          </View>
        </SlideUpViewDelayed>

        {/* Why Choose Stayline */}
        <View style={styles.sectionCardAlt}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionIconWrap}>
              <MaterialCommunityIcons name="star-circle" size={26} color="#1e40af" />
            </View>
            <Text style={[styles.sectionTitle, styles.sectionTitleCenter]}>{t("home.why_choose.title")}</Text>
          </View>
          <View style={[styles.whyGrid, rowStyle]}>
            {WHY_KEYS.map((key, i) => (
              <SlideUpViewDelayed key={key} delayMs={staggerDelay(i)}>
                <View style={[styles.whyCard, isRTL && styles.whyCardRTL]}>
                  <View style={styles.whyCardIconWrap}>
                    <MaterialCommunityIcons name={WHY_ICONS[key] as any} size={24} color="#1e40af" />
                  </View>
                  <Text style={[styles.whyCardText, { textAlign }]} numberOfLines={2}>
                    {t(`about.${key}`)}
                  </Text>
                </View>
              </SlideUpViewDelayed>
            ))}
          </View>
        </View>

        {/* Our Properties */}
        <SlideUpViewDelayed delayMs={100}>
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconWrap}>
                <MaterialCommunityIcons name="office-building" size={26} color="#1e40af" />
              </View>
              <Text style={[styles.sectionTitle, { textAlign: textAlign as "left" }]}>{t("about.properties")}</Text>
            </View>
            <Text style={[styles.propertiesDesc, { textAlign }]}>
              Apartments 415, 504 and more — prime locations with world-class amenities.
            </Text>
            <View style={styles.propertiesImageWrap}>
              <ImageBackground
                source={{ uri: "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?q=80&w=800" }}
                style={styles.propertiesImage}
                resizeMode="cover"
              />
            </View>
          </View>
        </SlideUpViewDelayed>

        {/* Team */}
        <View style={styles.sectionCardLight}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionIconWrap}>
              <MaterialCommunityIcons name="account-group" size={26} color="#1e40af" />
            </View>
            <Text style={[styles.sectionTitle, styles.sectionTitleCenter]}>{t("about.team")}</Text>
          </View>
          <View style={[styles.teamRow, rowStyle]}>
            {TEAM.map((member, i) => (
              <SlideUpViewDelayed key={i} delayMs={staggerDelay(i)}>
                <View style={styles.teamCard}>
                  <View style={styles.teamAvatar}>
                    <MaterialCommunityIcons name="account" size={40} color="#1e40af" />
                  </View>
                  <Text style={styles.teamName}>{member.name}</Text>
                  <Text style={styles.teamRole}>{member.role}</Text>
                </View>
              </SlideUpViewDelayed>
            ))}
          </View>
        </View>

        {/* Statistics */}
        <FadeInView style={styles.sectionCardBlue}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionIconWrapBlue}>
              <MaterialCommunityIcons name="chart-box" size={26} color="#fff" />
            </View>
            <Text style={styles.sectionTitleWhite}>{t("about.statistics")}</Text>
          </View>
          <View style={[styles.statsGrid, rowStyle]}>
            {STAT_KEYS.map((key, i) => (
              <View key={key} style={styles.statItem}>
                <MaterialCommunityIcons name={STAT_ICONS[key] as any} size={28} color="rgba(255,255,255,0.9)" />
                <Text style={styles.statValue}>{STAT_VALUES[key]}</Text>
                <Text style={styles.statLabel}>{t(`stats.${key}`)}</Text>
              </View>
            ))}
          </View>
        </FadeInView>

        {/* Testimonials */}
        <SlideUpViewDelayed delayMs={50}>
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconWrap}>
                <MaterialCommunityIcons name="format-quote-close" size={26} color="#1e40af" />
              </View>
              <Text style={[styles.sectionTitle, styles.sectionTitleCenter]}>{t("about.testimonials")}</Text>
            </View>
            <Text style={styles.testimonialQuote}>{t("home.testimonials.guest1_text")}</Text>
            <Text style={styles.testimonialAuthor}>
              — {t("home.testimonials.guest1_name")}, {t("home.testimonials.guest1_room")}
            </Text>
          </View>
        </SlideUpViewDelayed>

        {/* CTA */}
        <FadeInView style={styles.ctaSection}>
          <Text style={styles.ctaTitle}>{t("about.cta_title")}</Text>
          <Text style={styles.ctaSubtitle}>{t("about.cta_subtitle")}</Text>
          <View style={[styles.ctaRow, rowStyle]}>
            <Button
              title={t("about.browse_rooms")}
              onPress={() => router.push("/(tabs)/rooms")}
              variant="primary"
              className="flex-1"
            />
            <Button
              title={t("about.contact_us")}
              onPress={() => router.push("/(tabs)/contact")}
              variant="outline"
              className="flex-1"
            />
          </View>
        </FadeInView>

        <Footer />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f1f5f9" },
  scrollView: { flex: 1 },
  scrollContent: { paddingBottom: 24 },
  hero: {
    minHeight: 220,
    paddingVertical: 40,
    paddingHorizontal: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(30,64,175,0.82)",
  },
  heroBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#fff",
    textAlign: "center",
    marginBottom: 8,
  },
  heroSubtitle: {
    fontSize: 16,
    color: "rgba(255,255,255,0.92)",
    textAlign: "center",
    maxWidth: 320,
  },
  sectionCard: {
    marginHorizontal: 16,
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 24,
    backgroundColor: "#fff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(0,0,0,0.06)" } : { elevation: 3 }),
  },
  sectionCardAlt: {
    marginHorizontal: 16,
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 24,
    backgroundColor: "#eff6ff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#bfdbfe",
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(30,64,175,0.08)" } : { elevation: 2 }),
  },
  sectionCardLight: {
    marginHorizontal: 16,
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 24,
    backgroundColor: "#f8fafc",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(0,0,0,0.04)" } : { elevation: 2 }),
  },
  sectionCardBlue: {
    marginHorizontal: 16,
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 28,
    backgroundColor: "#1e40af",
    borderRadius: 20,
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 24px rgba(30,64,175,0.4)" } : { elevation: 4 }),
  },
  sectionHeader: { marginBottom: 20 },
  sectionIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "rgba(30,64,175,0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  sectionIconWrapBlue: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 20, fontWeight: "700", color: "#0f172a" },
  sectionTitleCenter: { textAlign: "center" },
  sectionTitleWhite: { fontSize: 20, fontWeight: "700", color: "#fff", textAlign: "center" },
  storyRow: { flexDirection: "row", alignItems: "flex-start", marginBottom: 14 },
  storyIcon: { marginRight: 12, marginTop: 2 },
  storyIconRTL: { marginRight: 0, marginLeft: 12 },
  storyText: { flex: 1, fontSize: 15, color: "#475569", lineHeight: 22 },
  storyLabel: { fontWeight: "600", color: "#1e293b" },
  whyGrid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 },
  whyCard: {
    width: "50%",
    paddingHorizontal: 6,
    marginBottom: 12,
    minWidth: 140,
  },
  whyCardRTL: { alignSelf: "flex-end" },
  whyCardIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
    ...(Platform.OS === "web" ? { boxShadow: "0 1px 4px rgba(0,0,0,0.06)" } : {}),
  },
  whyCardText: { fontSize: 14, fontWeight: "600", color: "#1e293b" },
  propertiesDesc: { fontSize: 15, color: "#64748b", marginBottom: 16, lineHeight: 22 },
  propertiesImageWrap: { borderRadius: 16, overflow: "hidden", height: 180, borderWidth: 1, borderColor: "#e2e8f0" },
  propertiesImage: { width: "100%", height: "100%" },
  teamRow: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -8 },
  teamCard: { width: "33.33%", paddingHorizontal: 8, marginBottom: 20, alignItems: "center", minWidth: 100 },
  teamAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(30,64,175,0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  teamName: { fontSize: 16, fontWeight: "700", color: "#0f172a", marginBottom: 4 },
  teamRole: { fontSize: 13, color: "#64748b" },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -8 },
  statItem: {
    width: "50%",
    paddingHorizontal: 8,
    marginBottom: 20,
    alignItems: "center",
    minWidth: 100,
  },
  statValue: { fontSize: 28, fontWeight: "800", color: "#fff", marginTop: 8 },
  statLabel: { fontSize: 13, color: "rgba(255,255,255,0.85)", marginTop: 4 },
  testimonialQuote: { fontSize: 16, color: "#475569", fontStyle: "italic", textAlign: "center", lineHeight: 24, marginBottom: 12 },
  testimonialAuthor: { fontSize: 14, color: "#64748b", textAlign: "center" },
  ctaSection: {
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 8,
    paddingVertical: 28,
    paddingHorizontal: 20,
    backgroundColor: "#fff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(0,0,0,0.06)" } : { elevation: 3 }),
  },
  ctaTitle: { fontSize: 22, fontWeight: "700", color: "#0f172a", textAlign: "center", marginBottom: 8 },
  ctaSubtitle: { fontSize: 15, color: "#64748b", textAlign: "center", marginBottom: 24 },
  ctaRow: { flexDirection: "row", gap: 12 },
});
