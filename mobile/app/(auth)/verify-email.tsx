/**
 * Email verification: message and resend option. Shown after successful registration.
 * UI aligned with register/login: logo, card, styled buttons.
 */
import React, { useState } from "react";

import { View, Text, ScrollView, I18nManager, StyleSheet, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui";

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 48,
  },
  logoRow: {
    alignItems: "center",
    marginBottom: 28,
  },
  logoInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  logoInnerRTL: {
    flexDirection: "row-reverse",
  },
  logoIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(30, 64, 175, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  logoIconWrapRTL: {
    marginRight: 0,
    marginLeft: 12,
  },
  logoText: {
    fontSize: 26,
    fontWeight: "700",
    color: "#1e293b",
  },
  logoAccent: {
    color: "#1e40af",
  },
  hero: {
    alignItems: "center",
    marginBottom: 28,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "rgba(30, 64, 175, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: "#1e40af",
    textAlign: "center",
    marginBottom: 8,
  },
  message: {
    fontSize: 15,
    color: "#64748b",
    textAlign: "center",
    lineHeight: 22,
    paddingHorizontal: 8,
  },
  emailText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1e40af",
    marginTop: 12,
    textAlign: "center",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 24,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }
      : { elevation: 2, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 }),
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.04)",
  },
  resendBtn: {
    marginBottom: 14,
  },
  signInBtn: {
    minHeight: 52,
  },
});

export default function VerifyEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { t } = useTranslation();
  const [resending, setResending] = useState(false);
  const isRTL = I18nManager.isRTL;

  const handleResend = async () => {
    setResending(true);
    try {
      // TODO: call POST /auth/resend-verification/ when backend supports it
      await new Promise((r) => setTimeout(r, 800));
    } finally {
      setResending(false);
    }
  };

  return (
    <View style={styles.page}>
      <Header showBack title={t("auth.verify_email_title")} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.logoRow, isRTL && styles.logoInnerRTL]}>
          <View style={[styles.logoInner, isRTL && styles.logoInnerRTL]}>
            <View style={[styles.logoIconWrap, isRTL && styles.logoIconWrapRTL]}>
              <MaterialCommunityIcons name="window-closed-variant" size={28} color="#1e40af" />
            </View>
            <Text style={styles.logoText}>
              Stay<Text style={styles.logoAccent}>l</Text>ine
            </Text>
          </View>
        </View>

        <View style={styles.hero}>
          <View style={styles.iconCircle}>
            <MaterialCommunityIcons name="email-check-outline" size={36} color="#1e40af" />
          </View>
          <Text style={styles.title}>{t("auth.verify_email_title")}</Text>
          <Text style={styles.message}>{t("auth.verify_email_message")}</Text>
          {params.email ? <Text style={styles.emailText}>{params.email}</Text> : null}
        </View>

        <View style={styles.card}>
          <Button
            title={t("auth.resend_email")}
            onPress={handleResend}
            isLoading={resending}
            variant="outline"
            size="lg"
            style={styles.resendBtn}
            accessibilityLabel={t("auth.resend_email")}
          />
          <Button
            title={t("auth.sign_in")}
            onPress={() => router.replace("/(auth)/login")}
            variant="primary"
            size="lg"
            style={styles.signInBtn}
            accessibilityLabel={t("auth.sign_in")}
          />
        </View>
      </ScrollView>
    </View>
  );
}
