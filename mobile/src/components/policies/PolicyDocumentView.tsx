/**
 * Long-form legal / policy page: sections from i18n `policies.<slug>.*`.
 * Web: document.title + meta description. Styled hero + section cards (Stayline blues).
 */
import React, { useEffect, useMemo } from "react";

import { View, Text, ScrollView, StyleSheet, I18nManager, Platform } from "react-native";

import { useTranslation } from "react-i18next";

import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { colors, radius, spacing, typography } from "@/components/ui/theme";

export type PolicySlug =
  | "privacy"
  | "terms"
  | "cancellation"
  | "payment"
  | "cookies"
  | "acceptable_use";

const MAX_SECTIONS = 10;

export function PolicyDocumentView({ slug }: { slug: PolicySlug }) {
  const { t, i18n } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const base = `policies.${slug}`;

  const sections = useMemo(() => {
    const out: { heading: string; body: string }[] = [];
    for (let i = 1; i <= MAX_SECTIONS; i++) {
      const h = t(`${base}.s${i}_h`, { defaultValue: "" });
      const p = t(`${base}.s${i}_p`, { defaultValue: "" });
      if (!h && !p) break;
      out.push({ heading: h, body: p });
    }
    return out;
  }, [base, t, i18n.language]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const title = t(`${base}.meta_title`);
    const desc = t(`${base}.meta_description`);
    document.title = title;
    let el = document.querySelector('meta[name="description"]');
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute("name", "description");
      document.head.appendChild(el);
    }
    el.setAttribute("content", desc);
  }, [base, t, i18n.language]);

  const pageTitle = t(`${base}.page_title`);

  return (
    <View style={styles.page} accessibilityRole="none">
      <Header showBack title={pageTitle} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator
      >
        <View style={[styles.heroBand, isRTL && styles.heroBandRtl]}>
          <View style={styles.heroAccent} />
          <Text style={[styles.banner, isRTL && styles.rtl]}>{t("policies.common.draft_banner")}</Text>
          <Text style={[styles.updated, isRTL && styles.rtl]}>
            {t("policies.common.last_updated_label")}:{" "}
            {new Date().toLocaleDateString(i18n.language || "en", {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </Text>
        </View>

        <View nativeID="policy-main" style={[styles.article, isRTL && styles.rtl]}>
          {sections.map((sec, idx) => (
            <View key={`${slug}-${idx}`} style={styles.sectionCard} accessibilityRole="text">
              {sec.heading ? (
                <Text style={[styles.h2, isRTL && styles.rtl]} accessibilityRole="header">
                  {sec.heading}
                </Text>
              ) : null}
              {sec.body ? (
                <Text style={[styles.body, isRTL && styles.rtl]}>{sec.body}</Text>
              ) : null}
            </View>
          ))}
          <View style={[styles.footerCard, isRTL && styles.rtl]}>
            <Text style={styles.footerNote}>
              {t("policies.common.operator")} — {t("policies.common.contact_email")} ·{" "}
              {t("policies.common.contact_phone")}
            </Text>
            <Text style={styles.footerNote}>{t("policies.common.address_sample")}</Text>
            <Text style={styles.footerNote}>{t("policies.common.governing_note")}</Text>
          </View>
        </View>
        <Footer />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f8fafc" },
  scroll: { flex: 1 },
  scrollContent: {
    paddingBottom: spacing[8],
    maxWidth: 760,
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: spacing[4],
  },
  heroBand: {
    marginTop: spacing[2],
    marginBottom: spacing[5],
    padding: spacing[5],
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "rgba(30, 64, 175, 0.1)",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 12px 40px rgba(30, 64, 175, 0.07)" }
      : { elevation: 2 }),
  },
  heroBandRtl: { alignItems: "flex-end" },
  heroAccent: {
    width: 40,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.primary,
    marginBottom: spacing[3],
  },
  rtl: { writingDirection: "rtl", textAlign: "right" },
  banner: {
    ...typography.sm,
    color: colors.error,
    fontWeight: "700",
    marginBottom: spacing[3],
    lineHeight: 20,
    padding: spacing[3],
    borderRadius: radius.md,
    backgroundColor: "rgba(239, 68, 68, 0.06)",
    borderLeftWidth: 4,
    borderLeftColor: colors.error,
  },
  updated: {
    ...typography.sm,
    color: colors.gray600,
  },
  article: {
    paddingBottom: spacing[4],
  },
  sectionCard: {
    marginBottom: spacing[3],
    padding: spacing[4],
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  h2: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.primaryDark,
    marginBottom: spacing[2],
    lineHeight: 24,
  },
  body: {
    ...typography.base,
    color: colors.gray700,
    lineHeight: 24,
  },
  footerCard: {
    marginTop: spacing[2],
    padding: spacing[4],
    borderRadius: radius.lg,
    backgroundColor: "rgba(30, 64, 175, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(30, 64, 175, 0.12)",
  },
  footerNote: {
    ...typography.sm,
    color: colors.gray600,
    marginTop: spacing[2],
    lineHeight: 20,
  },
});
