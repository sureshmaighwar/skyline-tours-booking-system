/**
 * Site footer: full marketing layout or compact strip for detail/checkout flows.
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

import { brandLogoHorizontalCompact } from "@/constants/brandAssets";
import { useTranslation } from "@/hooks/useTranslation";
import { colors, radius, spacing, typography } from "@/components/ui/theme";

const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

const SOCIAL = [
  { id: "facebook", icon: "facebook", url: "https://facebook.com" },
  { id: "instagram", icon: "instagram", url: "https://instagram.com" },
  { id: "twitter", icon: "twitter", url: "https://twitter.com" },
  { id: "linkedin", icon: "linkedin", url: "https://linkedin.com" },
] as const;

const LINK_CHIPS: { labelKey: string; route: string }[] = [
  { labelKey: "nav.home", route: "/(tabs)" },
  { labelKey: "nav.rooms", route: "/(tabs)/rooms" },
  { labelKey: "home.footer.about_us", route: "/(tabs)/about" },
  { labelKey: "nav.contact", route: "/(tabs)/contact" },
  { labelKey: "nav.policies", route: "/(tabs)/policies" },
];

export type FooterVariant = "full" | "compact";

export interface FooterProps {
  variant?: FooterVariant;
}

export function Footer({ variant = "full" }: FooterProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const currentYear = new Date().getFullYear();
  const isRTL = I18nManager.isRTL;

  const isWide = width >= 900;
  const isNarrow = width < 400;
  const pad = isNarrow ? spacing[4] : spacing[5];
  const isCompact = variant === "compact";

  const handleSubscribe = () => {
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail("");
  };

  if (isCompact) {
    return (
      <View style={[styles.footer, styles.footerCompact, isRTL && styles.footerRTL]}>
        <View style={styles.brandBar} />
        <View style={[styles.trustStrip, styles.trustStripCompact, isRTL && styles.trustStripRTL]}>
          <View style={styles.trustItem}>
            <MaterialCommunityIcons name="shield-check" size={16} color={colors.primary} />
            <Text style={styles.trustTextCompact}>{t("room_detail.secure_booking")}</Text>
          </View>
          <View style={styles.trustItem}>
            <MaterialCommunityIcons name="tag-outline" size={16} color={colors.primary} />
            <Text style={styles.trustTextCompact}>{t("room_detail.best_price")}</Text>
          </View>
        </View>
        <View style={[styles.compactRow, { paddingHorizontal: pad }, isRTL && styles.compactRowRTL]}>
          <Pressable onPress={() => router.push("/(tabs)" as any)} accessibilityRole="link">
            <Image source={brandLogoHorizontalCompact} style={styles.logoImageCompact} resizeMode="contain" />
          </Pressable>
          <View style={[styles.compactLinks, isRTL && styles.chipWrapRtl]}>
            {LINK_CHIPS.slice(0, 4).map((l) => (
              <Pressable
                key={l.route}
                onPress={() => router.push(l.route as any)}
                style={({ pressed }) => [styles.compactChip, pressed && styles.chipPressed]}
              >
                <Text style={styles.compactChipText}>{t(l.labelKey)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={[styles.bottomBar, styles.bottomBarCompact, isRTL && styles.bottomBarRtl, { paddingHorizontal: pad }]}>
          <Text style={styles.bottomText}>
            © {currentYear} Stayline · {t("home.footer.copyright")}
          </Text>
          <View style={[styles.payIcons, isRTL && styles.payIconsRtl]}>
            <MaterialCommunityIcons name="credit-card-outline" size={18} color="rgba(255,255,255,0.7)" />
            <MaterialCommunityIcons name="shield-check-outline" size={18} color="rgba(255,255,255,0.7)" style={{ marginLeft: spacing[2] }} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.footer, isRTL && styles.footerRTL]}>
      <View style={styles.brandBar} />
      <View style={[styles.trustStrip, isRTL && styles.trustStripRTL]}>
        <View style={styles.trustItem}>
          <MaterialCommunityIcons name="shield-check" size={18} color={colors.primary} />
          <Text style={styles.trustText}>{t("room_detail.secure_booking")}</Text>
        </View>
        <View style={styles.trustItem}>
          <MaterialCommunityIcons name="tag-outline" size={18} color={colors.primary} />
          <Text style={styles.trustText}>{t("room_detail.best_price")}</Text>
        </View>
        <View style={styles.trustItem}>
          <MaterialCommunityIcons name="headset" size={18} color={colors.primary} />
          <Text style={styles.trustText}>{t("home.footer.contact")}</Text>
        </View>
      </View>

      <View style={[styles.inner, { paddingHorizontal: pad, paddingTop: spacing[6], paddingBottom: spacing[5] }]}>
        <View style={[styles.mainRow, isWide ? styles.mainRowWide : styles.mainRowStack]}>
          <View style={[styles.brandCol, isWide && styles.brandColWide]}>
            <Image source={brandLogoHorizontalCompact} style={styles.logoImage} resizeMode="contain" />
            <Text style={[styles.blurb, isRTL && styles.textRTL]} numberOfLines={3}>
              {t("home.footer.description")}
            </Text>
            <View style={[styles.socialRow, isRTL && styles.socialRowRtl]}>
              {SOCIAL.map(({ id, icon, url }) => (
                <Pressable
                  key={id}
                  onPress={() => Linking.openURL(url)}
                  hitSlop={HIT_SLOP}
                  style={({ pressed }) => [styles.socialDot, pressed && styles.socialDotPressed]}
                  accessibilityRole="button"
                  accessibilityLabel={id}
                >
                  <MaterialCommunityIcons name={icon as "facebook"} size={18} color={colors.primary} />
                </Pressable>
              ))}
            </View>
          </View>

          <View style={[styles.linksCol, isWide && styles.linksColWide]}>
            <Text style={[styles.sectionLabel, isRTL && styles.textRTL]}>{t("home.footer.quick_links")}</Text>
            <View style={[styles.chipWrap, isRTL && styles.chipWrapRtl]}>
              {LINK_CHIPS.map((l) => (
                <Pressable
                  key={l.route}
                  onPress={() => router.push(l.route as any)}
                  style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
                  accessibilityRole="link"
                  accessibilityLabel={t(l.labelKey)}
                >
                  <Text style={styles.chipText}>{t(l.labelKey)}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={[styles.asideCol, isWide && styles.asideColWide]}>
            <Text style={[styles.sectionLabel, isRTL && styles.textRTL]}>{t("home.footer.contact")}</Text>
            <Pressable onPress={() => Linking.openURL("tel:+20 122 1232504")} style={styles.compactLine}>
              <MaterialCommunityIcons name="phone-outline" size={16} color={colors.primary} />
              <Text style={[styles.compactLineText, isRTL && styles.textRTL]} numberOfLines={1}>
                {t("home.footer.phone")}
              </Text>
            </Pressable>
            <Pressable onPress={() => Linking.openURL("mailto:info@skylineegypttours.com")} style={styles.compactLine}>
              <MaterialCommunityIcons name="email-outline" size={16} color={colors.primary} />
              <Text style={[styles.compactLineText, isRTL && styles.textRTL]} numberOfLines={1}>
                {t("home.footer.email")}
              </Text>
            </Pressable>
            <Text style={[styles.addressMini, isRTL && styles.textRTL]} numberOfLines={2}>
              {t("home.footer.address")}
            </Text>
            <Text style={[styles.hoursMini, isRTL && styles.textRTL]}>{t("home.footer.business_hours")}</Text>

            <View style={styles.newsletterBlock}>
              <Text style={[styles.sectionLabel, isRTL && styles.textRTL, { marginTop: spacing[3] }]}>
                {t("home.footer.newsletter")}
              </Text>
              {subscribed ? (
                <View style={[styles.successRow, isRTL && styles.successRowRtl]}>
                  <MaterialCommunityIcons name="check-circle" size={18} color={colors.success} />
                  <Text style={styles.successText}>{t("home.footer.subscribe_success")}</Text>
                </View>
              ) : (
                <View style={[styles.nlRow, isRTL && styles.nlRowRtl]}>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder={t("home.footer.newsletter_placeholder")}
                    placeholderTextColor={colors.gray400}
                    style={[styles.nlInput, isRTL && styles.textRTL]}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  <Pressable
                    onPress={handleSubscribe}
                    style={({ pressed }) => [styles.nlBtn, pressed && styles.nlBtnPressed]}
                  >
                    <Text style={styles.nlBtnText}>{t("home.footer.subscribe")}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        </View>
      </View>

      <View style={[styles.bottomBar, isRTL && styles.bottomBarRtl, { paddingHorizontal: pad }]}>
        <Text style={styles.bottomText}>
          © {currentYear} Stayline · {t("home.footer.copyright")}
        </Text>
        <View style={[styles.payIcons, isRTL && styles.payIconsRtl]}>
          <MaterialCommunityIcons name="credit-card-outline" size={20} color={colors.gray500} />
          <MaterialCommunityIcons name="shield-check-outline" size={20} color={colors.gray500} style={{ marginLeft: spacing[2] }} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    width: "100%",
    backgroundColor: "#f4f7fc",
    borderTopWidth: 1,
    borderTopColor: "rgba(30, 64, 175, 0.12)",
    flexShrink: 0,
  },
  footerCompact: {
    marginTop: spacing[2],
  },
  footerRTL: { writingDirection: "rtl" },
  brandBar: {
    height: 4,
    width: "100%",
    backgroundColor: colors.primary,
  },
  trustStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: spacing[4],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    backgroundColor: "rgba(30, 64, 175, 0.06)",
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  trustStripCompact: {
    paddingVertical: spacing[2],
    gap: spacing[3],
  },
  trustStripRTL: { flexDirection: "row-reverse" },
  trustItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  trustText: { ...typography.sm, fontWeight: "600", color: colors.gray700 },
  trustTextCompact: { ...typography.xs, fontWeight: "600", color: colors.gray700 },
  inner: {
    width: "100%",
    maxWidth: 1120,
    alignSelf: "center",
  },
  mainRow: {
    gap: spacing[5],
  },
  mainRowWide: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    flexWrap: "nowrap",
  },
  mainRowStack: {
    flexDirection: "column",
  },
  brandCol: {
    flexShrink: 0,
    maxWidth: 280,
  },
  brandColWide: { flex: 1.1, minWidth: 200 },
  logoImage: { width: 152, height: 52, marginBottom: spacing[2] },
  logoImageCompact: { width: 120, height: 40 },
  blurb: {
    ...typography.sm,
    color: colors.gray700,
    lineHeight: 20,
    marginBottom: spacing[3],
  },
  textRTL: { writingDirection: "rtl", textAlign: "right" },
  socialRow: { flexDirection: "row", flexWrap: "wrap" },
  socialRowRtl: { flexDirection: "row-reverse" },
  socialDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginRight: spacing[2],
    marginBottom: spacing[1],
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "rgba(30, 64, 175, 0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  socialDotPressed: { backgroundColor: "rgba(30, 64, 175, 0.06)" },
  linksCol: {
    flexGrow: 1,
    minWidth: 200,
  },
  linksColWide: { flex: 1.2, maxWidth: 360 },
  asideCol: {
    minWidth: 220,
  },
  asideColWide: { flex: 1, maxWidth: 320 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.1,
    color: colors.primaryDark,
    textTransform: "uppercase",
    marginBottom: spacing[2],
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -spacing[1],
  },
  chipWrapRtl: { flexDirection: "row-reverse" },
  chip: {
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
    borderRadius: radius.full,
    margin: spacing[1],
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "rgba(30, 64, 175, 0.22)",
  },
  chipPressed: {
    backgroundColor: "rgba(30, 64, 175, 0.08)",
    borderColor: colors.primary,
  },
  chipText: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.primaryDark,
  },
  compactRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing[3],
    paddingVertical: spacing[3],
    maxWidth: 1120,
    alignSelf: "center",
    width: "100%",
  },
  compactRowRTL: { flexDirection: "row-reverse" },
  compactLinks: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
    flex: 1,
    justifyContent: "flex-end",
  },
  compactChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "rgba(30, 64, 175, 0.18)",
  },
  compactChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primaryDark,
  },
  compactLine: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing[2],
    gap: spacing[2],
  },
  compactLineText: {
    ...typography.sm,
    color: colors.gray800,
    flex: 1,
    fontWeight: "600",
  },
  addressMini: {
    ...typography.xs,
    color: colors.gray600,
    marginTop: spacing[1],
    lineHeight: 16,
  },
  hoursMini: {
    ...typography.xs,
    color: colors.gray500,
    marginTop: spacing[1],
    fontWeight: "600",
  },
  newsletterBlock: { marginTop: spacing[1] },
  nlRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing[2],
    marginTop: spacing[1],
  },
  nlRowRtl: { flexDirection: "row-reverse" },
  nlInput: {
    flex: 1,
    minWidth: 120,
    height: 40,
    borderRadius: radius.md,
    paddingHorizontal: spacing[3],
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderInput,
    fontSize: 14,
    color: colors.gray900,
  },
  nlBtn: {
    paddingHorizontal: spacing[4],
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 14px rgba(30,64,175,0.25)" } : { elevation: 2 }),
  },
  nlBtnPressed: { opacity: 0.9 },
  nlBtnText: {
    ...typography.sm,
    fontWeight: "800",
    color: colors.white,
  },
  successRow: { flexDirection: "row", alignItems: "center", gap: spacing[2], marginTop: spacing[2] },
  successRowRtl: { flexDirection: "row-reverse" },
  successText: { ...typography.sm, color: colors.success, fontWeight: "600", flex: 1 },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    paddingVertical: spacing[3],
    backgroundColor: colors.primaryDark,
    gap: spacing[3],
  },
  bottomBarCompact: {
    paddingVertical: spacing[2],
  },
  bottomBarRtl: { flexDirection: "row-reverse" },
  bottomText: {
    ...typography.xs,
    color: "rgba(255,255,255,0.82)",
    flexShrink: 1,
  },
  payIcons: { flexDirection: "row", alignItems: "center" },
  payIconsRtl: { flexDirection: "row-reverse" },
});
