/**
 * Policies hub — card grid with icons; strings from i18n (EN + locale merge / JA overlay).
 */
import React, { useEffect, useMemo } from "react";

import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  I18nManager,
  Platform,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { colors, radius, spacing, typography } from "@/components/ui/theme";
import { useTranslation } from "@/hooks/useTranslation";

type Card = {
  route: string;
  titleKey: string;
  descKey: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
};

const CARDS: Card[] = [
  {
    route: "/(tabs)/policies/privacy",
    titleKey: "policies.index.card_privacy",
    descKey: "policies.index.card_privacy_desc",
    icon: "shield-lock-outline",
  },
  {
    route: "/(tabs)/policies/terms",
    titleKey: "policies.index.card_terms",
    descKey: "policies.index.card_terms_desc",
    icon: "file-document-outline",
  },
  {
    route: "/(tabs)/policies/cancellation",
    titleKey: "policies.index.card_cancellation",
    descKey: "policies.index.card_cancellation_desc",
    icon: "calendar-remove-outline",
  },
  {
    route: "/(tabs)/policies/payment",
    titleKey: "policies.index.card_payment",
    descKey: "policies.index.card_payment_desc",
    icon: "credit-card-outline",
  },
  {
    route: "/(tabs)/policies/cookies",
    titleKey: "policies.index.card_cookies",
    descKey: "policies.index.card_cookies_desc",
    icon: "cookie",
  },
  {
    route: "/(tabs)/policies/acceptable-use",
    titleKey: "policies.index.card_acceptable",
    descKey: "policies.index.card_acceptable_desc",
    icon: "gavel",
  },
];

export default function PoliciesIndexScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const isRTL = I18nManager.isRTL;
  const { width } = useWindowDimensions();
  const twoCol = width >= 640;

  const heroPad = useMemo(() => Math.max(spacing[4], (width - 720) / 2 + spacing[4]), [width]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    document.title = t("policies.index.meta_title");
    let el = document.querySelector('meta[name="description"]');
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute("name", "description");
      document.head.appendChild(el);
    }
    el.setAttribute("content", t("policies.index.meta_description"));
  }, [t, i18n.language]);

  return (
    <View style={styles.page}>
      <Header showBack title={t("policies.index.title")} />
      <ScrollView contentContainerStyle={styles.scrollRoot} showsVerticalScrollIndicator>
        <View style={[styles.hero, { paddingHorizontal: heroPad }]}>
          <View style={[styles.heroInner, isRTL && styles.heroInnerRtl]}>
            <View style={styles.heroAccent} />
            <Text style={[styles.heroTitle, isRTL && styles.rtl]}>{t("policies.index.title")}</Text>
            <Text style={[styles.heroSubtitle, isRTL && styles.rtl]}>{t("policies.index.subtitle")}</Text>
          </View>
        </View>

        <View style={[styles.gridWrap, { paddingHorizontal: spacing[4] }]}>
          <View style={[styles.grid, twoCol && styles.gridTwo]}>
            {CARDS.map((c) => (
              <Pressable
                key={c.route}
                onPress={() => router.push(c.route as any)}
                style={({ pressed }) => [styles.card, twoCol && styles.cardHalf, pressed && styles.cardPressed]}
                accessibilityRole="button"
              >
                <View style={[styles.cardTop, isRTL && styles.cardTopRtl]}>
                  <View style={styles.iconBubble}>
                    <MaterialCommunityIcons name={c.icon} size={26} color={colors.primary} />
                  </View>
                  <MaterialCommunityIcons
                    name={isRTL ? "chevron-left" : "chevron-right"}
                    size={22}
                    color={colors.gray400}
                  />
                </View>
                <Text style={[styles.cardTitle, isRTL && styles.rtl]}>{t(c.titleKey)}</Text>
                <Text style={[styles.cardDesc, isRTL && styles.rtl]}>{t(c.descKey)}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <Footer />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.white },
  scrollRoot: {
    paddingBottom: spacing[8],
  },
  hero: {
    backgroundColor: colors.primaryDark,
    paddingTop: spacing[8],
    paddingBottom: spacing[8],
    marginBottom: spacing[5],
  },
  heroInner: {
    maxWidth: 720,
    width: "100%",
    alignSelf: "center",
  },
  heroInnerRtl: { alignItems: "flex-end" },
  heroAccent: {
    width: 48,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.secondaryLight,
    marginBottom: spacing[4],
  },
  heroTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.white,
    letterSpacing: -0.3,
    marginBottom: spacing[2],
    lineHeight: 32,
  },
  heroSubtitle: {
    ...typography.base,
    color: "rgba(255,255,255,0.88)",
    lineHeight: 24,
    maxWidth: 560,
  },
  rtl: { writingDirection: "rtl", textAlign: "right" },
  gridWrap: {
    width: "100%",
    maxWidth: 800,
    alignSelf: "center",
  },
  grid: {
    flexDirection: "column",
    gap: spacing[3],
  },
  gridTwo: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: spacing[3],
  },
  card: {
    width: "100%",
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: "rgba(30, 64, 175, 0.12)",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 10px 40px rgba(15, 23, 42, 0.06)" }
      : {
          elevation: 3,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.07,
          shadowRadius: 14,
        }),
  },
  cardHalf: {
    width: "48%" as `${number}%`,
    minWidth: 280,
    flexGrow: 1,
  },
  cardPressed: {
    borderColor: colors.primary,
    transform: [{ scale: 0.992 }],
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing[3],
  },
  cardTopRtl: { flexDirection: "row-reverse" },
  iconBubble: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(59, 130, 246, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: {
    ...typography.lg,
    fontWeight: "800",
    color: colors.gray900,
    marginBottom: spacing[2],
  },
  cardDesc: {
    ...typography.sm,
    color: colors.gray600,
    lineHeight: 20,
  },
});
