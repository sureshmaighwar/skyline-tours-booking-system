/**
 * Professional footer: Stayline branding, 4 columns (desktop), Quick Links, Contact, Newsletter, copyright bar.
 */
import React, { useState } from "react";

import {
  View,
  Text,
  Pressable,
  Linking,
  I18nManager,
  useWindowDimensions,
  StyleSheet,
  TextInput,
  Platform,
  Image,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

import { FadeInView } from "@/components/ui";
import { brandLogoHorizontalCompact } from "@/constants/brandAssets";
import { useTranslation } from "@/hooks/useTranslation";

const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };
const MIN_TOUCH = 44;

const SOCIAL = [
  { id: "facebook", icon: "facebook", url: "https://facebook.com" },
  { id: "instagram", icon: "instagram", url: "https://instagram.com" },
  { id: "twitter", icon: "twitter", url: "https://twitter.com" },
  { id: "linkedin", icon: "linkedin", url: "https://linkedin.com" },
] as const;

const QUICK_LINKS: { labelKey: string; route: string }[] = [
  { labelKey: "nav.home", route: "/(tabs)" },
  { labelKey: "nav.rooms", route: "/(tabs)/rooms" },
  { labelKey: "home.footer.about_us", route: "/(tabs)/about" },
  { labelKey: "nav.contact", route: "/(tabs)/contact" },
  { labelKey: "home.footer.terms_conditions", route: "/(auth)/terms" },
  { labelKey: "home.footer.privacy_policy", route: "/(auth)/terms" },
];

export function Footer() {
  const router = useRouter();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const currentYear = new Date().getFullYear();
  const isRTL = I18nManager.isRTL;

  const isDesktop = width >= 1024;
  const isTablet = width >= 768;
  const isNarrow = width < 400;
  const numCols = isDesktop ? 4 : isTablet ? 2 : 1;
  const footerPadding = isNarrow ? 16 : 24;
  const colStyle = [
    styles.col,
    numCols === 4
      ? { flex: 1, width: "25%" as any }
      : numCols === 2
        ? { flex: 1, width: "50%" as any }
        : { width: "100%" as any },
  ];

  const handleSubscribe = () => {
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail("");
  };

  return (
    <View style={[styles.footer, isRTL && styles.footerRTL, { paddingHorizontal: footerPadding }]}>
      <FadeInView style={[styles.grid, numCols === 1 && styles.gridSingle]}>
        {/* Column 1: Brand */}
        <View style={colStyle}>
          <View style={[styles.logoRow, isRTL && styles.logoRowRTL]}>
            <View style={styles.logoCard}>
              <Image source={brandLogoHorizontalCompact} style={styles.logoImage} resizeMode="contain" />
            </View>
          </View>
          <Text style={styles.tagline}>{t("home.footer.tagline")}</Text>
          <Text style={styles.description}>{t("home.footer.description")}</Text>
          <View style={[styles.socialRow, isRTL && styles.socialRowRTL]}>
            {SOCIAL.map(({ id, icon, url }) => (
              <Pressable
                key={id}
                onPress={() => Linking.openURL(url)}
                hitSlop={HIT_SLOP}
                style={({ pressed }) => [
                  styles.socialBtn,
                  pressed && styles.socialBtnPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={id}
              >
                <MaterialCommunityIcons name={icon as any} size={24} color="#475569" />
              </Pressable>
            ))}
          </View>
        </View>

        {/* Column 2: Quick Links */}
        <View style={colStyle}>
          <Text style={styles.colTitle}>{t("home.footer.quick_links")}</Text>
          {QUICK_LINKS.map(({ labelKey, route }) => (
            <Pressable
              key={labelKey}
              onPress={() => router.push(route as any)}
              hitSlop={HIT_SLOP}
              style={({ pressed }) => [styles.linkWrap, pressed && styles.linkPressed]}
              accessibilityRole="link"
              accessibilityLabel={t(labelKey)}
            >
              <Text style={styles.linkText}>{t(labelKey)}</Text>
            </Pressable>
          ))}
        </View>

        {/* Column 3: Contact */}
        <View style={colStyle}>
          <Text style={styles.colTitle}>{t("home.footer.contact")}</Text>
          <Pressable
            onPress={() => Linking.openURL("tel:+20 122 1232504")}
            style={[styles.contactRow, isRTL && styles.contactRowRTL]}
          >
            <MaterialCommunityIcons name="phone-outline" size={20} color="#64748b" style={isRTL ? { marginLeft: 12 } : { marginRight: 12 }} />
            <Text style={styles.contactText}>{t("home.footer.phone")}</Text>
          </Pressable>
          <Pressable
            onPress={() => Linking.openURL("mailto:info@skylineegypttours.com")}
            style={[styles.contactRow, isRTL && styles.contactRowRTL]}
          >
            <MaterialCommunityIcons name="email-outline" size={20} color="#64748b" style={isRTL ? { marginLeft: 12 } : { marginRight: 12 }} />
            <Text style={styles.contactText}>{t("home.footer.email")}</Text>
          </Pressable>
          <View style={[styles.contactRow, isRTL && styles.contactRowRTL]}>
            <MaterialCommunityIcons name="map-marker-outline" size={20} color="#64748b" style={isRTL ? { marginLeft: 12 } : { marginRight: 12 }} />
            <Text style={styles.contactText}>{t("home.footer.address")}</Text>
          </View>
          <Text style={styles.contactText}>{t("home.footer.business_hours")}</Text>
        </View>

        {/* Column 4: Newsletter */}
        <View style={colStyle}>
          <Text style={styles.colTitle}>{t("home.footer.newsletter")}</Text>
          <Text style={styles.newsletterDesc}>{t("home.footer.newsletter_desc")}</Text>
          {subscribed ? (
            <View style={styles.successWrap}>
              <MaterialCommunityIcons name="check-circle" size={24} color="#86efac" />
              <Text style={styles.successText}>{t("home.footer.subscribe_success")}</Text>
            </View>
          ) : (
            <>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder={t("home.footer.newsletter_placeholder")}
                placeholderTextColor="#9ca3af"
                style={styles.newsletterInput}
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <Pressable
                onPress={handleSubscribe}
                style={({ pressed }) => [styles.subscribeBtn, pressed && styles.subscribeBtnPressed]}
              >
                <Text style={styles.subscribeText}>{t("home.footer.subscribe")}</Text>
              </Pressable>
            </>
          )}
        </View>
      </FadeInView>

      {/* Copyright bar */}
      <View style={[styles.copyrightBar, isRTL && styles.copyrightBarRTL, { marginHorizontal: -footerPadding, paddingHorizontal: footerPadding }]}>
        <Text style={styles.copyrightText}>© {currentYear} Stayline. {t("home.footer.copyright")}</Text>
        <View style={[styles.paymentRow, isRTL && styles.paymentRowRTL]}>
          <Text style={styles.paymentLabel}>{t("home.footer.payment_methods")}</Text>
          <View style={[styles.paymentIcons, isRTL && styles.paymentIconsRTL]}>
            <MaterialCommunityIcons name="credit-card-outline" size={28} color="#94a3b8" />
            <MaterialCommunityIcons name="credit-card-outline" size={28} color="#94a3b8" style={{ marginHorizontal: 8 }} />
            <MaterialCommunityIcons name="credit-card-outline" size={28} color="#94a3b8" />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    backgroundColor: "#f1f5f9",
    paddingTop: 56,
    paddingBottom: 40,
    maxWidth: "100%",
    borderTopWidth: 1,
    borderColor: "#e2e8f0",
  },
  footerRTL: { writingDirection: "rtl" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -12,
  },
  gridSingle: { flexDirection: "column" },
  col: {
    marginBottom: 32,
    paddingHorizontal: 12,
    minWidth: 200,
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  logoRowRTL: { flexDirection: "row-reverse" },
  logoCard: {
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    paddingHorizontal: 10,
    paddingVertical: 8,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 6px 16px rgba(0,0,0,0.18)" }
      : { elevation: 4, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 8 }),
  },
  logoImage: { width: 220, height: 78 },
  tagline: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0f172a",
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: "#475569",
    lineHeight: 20,
    marginBottom: 20,
    maxWidth: 260,
  },
  socialRow: {
    flexDirection: "row",
    gap: 16,
  },
  socialRowRTL: { flexDirection: "row-reverse" },
  socialBtn: {
    width: 44,
    height: 44,
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    borderRadius: 22,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
  },
  socialBtnPressed: {
    backgroundColor: "#e2e8f0",
  },
  colTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0f172a",
    marginBottom: 16,
  },
  linkWrap: {
    paddingVertical: 6,
    marginBottom: 6,
    minHeight: MIN_TOUCH,
    justifyContent: "center",
  },
  linkPressed: { opacity: 0.8 },
  linkText: {
    fontSize: 14,
    color: "#475569",
    fontWeight: "500",
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  contactRowRTL: { flexDirection: "row-reverse" },
  contactText: {
    fontSize: 14,
    color: "#334155",
    flex: 1,
  },
  newsletterDesc: {
    fontSize: 14,
    color: "#64748b",
    marginBottom: 16,
  },
  newsletterInput: {
    height: 48,
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#111827",
    marginBottom: 12,
  },
  subscribeBtn: {
    backgroundColor: "#1e40af",
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: "center",
    ...(Platform.OS === "web" ? { boxShadow: "0 2px 8px rgba(30,64,175,0.25)" } : { elevation: 2 }),
  },
  subscribeBtnPressed: { opacity: 0.92 },
  subscribeText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#fff",
  },
  successWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  successText: {
    fontSize: 14,
    color: "#059669",
    fontWeight: "600",
  },
  copyrightBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    backgroundColor: "#e8eef5",
    marginBottom: -40,
    paddingVertical: 18,
    gap: 16,
    borderTopWidth: 1,
    borderColor: "#e2e8f0",
  },
  copyrightBarRTL: { flexDirection: "row-reverse" },
  copyrightText: {
    fontSize: 14,
    color: "#64748b",
  },
  paymentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  paymentRowRTL: { flexDirection: "row-reverse" },
  paymentLabel: {
    fontSize: 12,
    color: "#64748b",
    fontWeight: "500",
  },
  paymentIcons: {
    flexDirection: "row",
    alignItems: "center",
  },
  paymentIconsRTL: { flexDirection: "row-reverse" },
});
