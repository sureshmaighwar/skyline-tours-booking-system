/**
 * Email verification: optional ?token= from email link (POST /auth/verify-email/), or instructions + resend.
 */
import React, { useEffect, useMemo, useState } from "react";

import { View, Text, ScrollView, StyleSheet, Platform, Image, ActivityIndicator } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useGlobalSearchParams, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Header } from "@/components/layout/Header";
import { Button, Toast } from "@/components/ui";
import { brandLogoHorizontal } from "@/constants/brandAssets";
import type { User } from "@/shared";
import { resendVerificationEmail, verifyEmailWithToken } from "@/services/auth.service";
import { useAuthStore } from "@/store/authStore";

function pickParam(v: string | string[] | undefined): string | undefined {
  if (v == null) return undefined;
  return Array.isArray(v) ? v[0] : v;
}

function mergeVerifiedUser(prev: User | null, verified: User): User {
  const isV = verified.is_verified ?? (verified as { email_verified?: boolean }).email_verified ?? true;
  return {
    ...(prev ?? ({} as User)),
    ...verified,
    is_verified: isV,
    email_verified: (verified as { email_verified?: boolean }).email_verified ?? isV,
  };
}

/** Same token must not be POSTed twice (backend consumes token); dedupe parallel/Strict Mode calls. */
const verifyInflight = new Map<string, Promise<User>>();

function verifyEmailOnce(token: string): Promise<User> {
  let p = verifyInflight.get(token);
  if (!p) {
    p = verifyEmailWithToken(token);
    verifyInflight.set(token, p);
    void p.finally(() => {
      verifyInflight.delete(token);
    });
  }
  return p;
}

const RESEND_COOLDOWN_SECONDS = 60;

function resendCooldownStorageKey(emailNorm: string): string {
  return `stayline_resend_verify_${emailNorm}`;
}

function readResendCooldownEnd(emailNorm: string): number | null {
  if (Platform.OS !== "web" || typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(resendCooldownStorageKey(emailNorm));
    if (!raw) return null;
    const t = parseInt(raw, 10);
    return Number.isFinite(t) ? t : null;
  } catch {
    return null;
  }
}

function writeResendCooldownEnd(emailNorm: string, endMs: number): void {
  if (Platform.OS !== "web" || typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(resendCooldownStorageKey(emailNorm), String(endMs));
  } catch {
    /* ignore */
  }
}

function clearResendCooldownEnd(emailNorm: string): void {
  if (Platform.OS !== "web" || typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(resendCooldownStorageKey(emailNorm));
  } catch {
    /* ignore */
  }
}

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
  logoCard: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    maxWidth: 320,
    width: "100%",
    alignItems: "center",
  },
  logoImage: { width: 240, height: 68 },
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
  loadingBox: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 16,
  },
  errorText: {
    fontSize: 15,
    color: "#b91c1c",
    textAlign: "center",
    lineHeight: 22,
  },
  cooldownHint: {
    fontSize: 13,
    color: "#64748b",
    textAlign: "center",
    marginTop: 8,
    lineHeight: 18,
  },
});

type Phase = "idle" | "submitting" | "success" | "error";

export default function VerifyEmailScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const local = useLocalSearchParams<{ email?: string | string[]; token?: string | string[] }>();
  const global = useGlobalSearchParams<{ token?: string | string[]; email?: string | string[] }>();
  const { t } = useTranslation();
  const [resending, setResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [toast, setToast] = useState<{ message: string; variant: "error" | "success" } | null>(null);

  const token = useMemo(
    () => pickParam(local.token) || pickParam(global.token),
    [local.token, global.token]
  );

  const [phase, setPhase] = useState<Phase>(() => (pickParam(local.token) || pickParam(global.token) ? "submitting" : "idle"));
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const email = useMemo(
    () => pickParam(local.email) || pickParam(global.email),
    [local.email, global.email]
  );

  const emailNorm = useMemo(() => (email?.trim().toLowerCase() ?? ""), [email]);

  const setUser = useAuthStore((s) => s.setUser);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    if (!token?.trim()) {
      setPhase("idle");
      return;
    }
    let cancelled = false;
    setPhase("submitting");
    setErrorKey(null);
    (async () => {
      try {
        const verified = await verifyEmailOnce(token);
        if (cancelled) return;
        const { user: prev, isAuthenticated: authed } = useAuthStore.getState();
        if (authed && prev && (prev.id === verified.id || prev.email?.toLowerCase() === verified.email?.toLowerCase())) {
          setUser(mergeVerifiedUser(prev, verified));
        }
        await queryClient.invalidateQueries({ queryKey: ["profile", "me"] });
        setPhase("success");
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : "errors.server_error";
        setErrorKey(msg.startsWith("auth.") || msg.startsWith("errors.") ? msg : "auth.verify_email_invalid_token");
        setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, setUser, queryClient]);

  useEffect(() => {
    if (!emailNorm) {
      setCooldownSeconds(0);
      return;
    }
    const end = readResendCooldownEnd(emailNorm);
    if (end == null) {
      setCooldownSeconds(0);
      return;
    }
    const sec = Math.ceil((end - Date.now()) / 1000);
    setCooldownSeconds(sec > 0 ? sec : 0);
  }, [emailNorm]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const id = setInterval(() => {
      setCooldownSeconds((s) => {
        if (s <= 1) {
          if (emailNorm) clearResendCooldownEnd(emailNorm);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [cooldownSeconds, emailNorm]);

  const trErr = (key: string) => (key.startsWith("auth.") || key.startsWith("errors.") ? t(key) : key);

  const handleResend = async () => {
    if (cooldownSeconds > 0 || resending) return;
    if (!emailNorm) {
      setToast({ message: t("auth.resend_verification_need_email"), variant: "error" });
      return;
    }
    setResending(true);
    try {
      await resendVerificationEmail(emailNorm);
      const end = Date.now() + RESEND_COOLDOWN_SECONDS * 1000;
      writeResendCooldownEnd(emailNorm, end);
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      setToast({ message: t("auth.resend_verification_sent"), variant: "success" });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "errors.server_error";
      setToast({
        message: trErr(msg.startsWith("auth.") || msg.startsWith("errors.") ? msg : "auth.resend_verification_failed"),
        variant: "error",
      });
    } finally {
      setResending(false);
    }
  };

  const goAfterSuccess = () => {
    if (isAuthenticated) {
      router.replace("/(tabs)/profile" as any);
    } else {
      router.replace("/(auth)/login");
    }
  };

  const showTokenFlow = Boolean(token?.trim());
  const showLoading = showTokenFlow && phase === "submitting";
  const showSuccess = showTokenFlow && phase === "success";
  const showError = showTokenFlow && phase === "error";

  return (
    <View style={styles.page}>
      <Header showBack title={t("auth.verify_email_title")} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.logoRow}>
          <View style={styles.logoCard}>
            <Image source={brandLogoHorizontal} style={styles.logoImage} resizeMode="contain" accessibilityIgnoresInvertColors />
          </View>
        </View>

        {showLoading ? (
          <View style={styles.loadingBox} accessibilityLiveRegion="polite">
            <ActivityIndicator size="large" color="#1e40af" />
            <Text style={styles.message}>{t("auth.verify_email_confirming")}</Text>
          </View>
        ) : null}

        {showSuccess ? (
          <View style={styles.hero}>
            <View style={styles.iconCircle}>
              <MaterialCommunityIcons name="check-decagram" size={40} color="#15803d" />
            </View>
            <Text style={[styles.title, { color: "#15803d" }]}>{t("auth.verify_email_success_title")}</Text>
            <Text style={styles.message}>{t("auth.verify_email_success_message")}</Text>
          </View>
        ) : null}

        {showError ? (
          <View style={styles.hero}>
            <View style={styles.iconCircle}>
              <MaterialCommunityIcons name="alert-circle-outline" size={40} color="#b91c1c" />
            </View>
            <Text style={[styles.title, { color: "#b91c1c" }]}>{t("auth.verify_email_error_title")}</Text>
            <Text style={styles.errorText}>{errorKey ? trErr(errorKey) : t("auth.verify_email_error_message")}</Text>
          </View>
        ) : null}

        {!showTokenFlow ? (
          <View style={styles.hero}>
            <View style={styles.iconCircle}>
              <MaterialCommunityIcons name="email-check-outline" size={36} color="#1e40af" />
            </View>
            <Text style={styles.title}>{t("auth.verify_email_title")}</Text>
            <Text style={styles.message}>{t("auth.verify_email_message")}</Text>
            {email ? <Text style={styles.emailText}>{email}</Text> : null}
          </View>
        ) : null}

        <View style={styles.card}>
          {showSuccess ? (
            <Button
              title={isAuthenticated ? t("profile.title") : t("auth.sign_in")}
              onPress={goAfterSuccess}
              variant="primary"
              size="lg"
              style={styles.signInBtn}
              accessibilityLabel={isAuthenticated ? t("profile.title") : t("auth.sign_in")}
            />
          ) : null}
          {showError ? (
            <>
              <Button
                title={t("auth.back_to_sign_in")}
                onPress={() => router.replace("/(auth)/login")}
                variant="outline"
                size="lg"
                style={styles.resendBtn}
              />
              {emailNorm ? (
                <>
                  {cooldownSeconds > 0 ? (
                    <Text style={styles.cooldownHint}>
                      {t("auth.resend_verification_cooldown", { seconds: cooldownSeconds })}
                    </Text>
                  ) : null}
                  <Button
                    title={
                      cooldownSeconds > 0
                        ? t("auth.resend_verification_in_seconds", { seconds: cooldownSeconds })
                        : t("auth.resend_email")
                    }
                    onPress={handleResend}
                    isLoading={resending}
                    disabled={resending || cooldownSeconds > 0}
                    variant="outline"
                    size="lg"
                    style={styles.resendBtn}
                    accessibilityLabel={t("auth.resend_email")}
                    accessibilityHint={
                      cooldownSeconds > 0 ? t("auth.resend_email_disabled_hint") : undefined
                    }
                  />
                </>
              ) : null}
              {isAuthenticated ? (
                <Button
                  title={t("profile.title")}
                  onPress={() => router.replace("/(tabs)/profile" as any)}
                  variant="primary"
                  size="lg"
                  style={styles.signInBtn}
                />
              ) : null}
            </>
          ) : null}
          {!showTokenFlow ? (
            <>
              {cooldownSeconds > 0 ? (
                <Text style={styles.cooldownHint}>
                  {t("auth.resend_verification_cooldown", { seconds: cooldownSeconds })}
                </Text>
              ) : null}
              <Button
                title={
                  cooldownSeconds > 0
                    ? t("auth.resend_verification_in_seconds", { seconds: cooldownSeconds })
                    : t("auth.resend_email")
                }
                onPress={handleResend}
                isLoading={resending}
                disabled={resending || cooldownSeconds > 0 || !emailNorm}
                variant="outline"
                size="lg"
                style={styles.resendBtn}
                accessibilityLabel={t("auth.resend_email")}
                accessibilityHint={!emailNorm ? t("auth.resend_verification_need_email") : cooldownSeconds > 0 ? t("auth.resend_email_disabled_hint") : undefined}
              />
              <Button
                title={t("auth.sign_in")}
                onPress={() => router.replace("/(auth)/login")}
                variant="primary"
                size="lg"
                style={styles.signInBtn}
                accessibilityLabel={t("auth.sign_in")}
              />
            </>
          ) : null}
        </View>
      </ScrollView>
      <Toast
        message={toast?.message ?? ""}
        variant={toast?.variant ?? "error"}
        visible={!!toast}
        onDismiss={() => setToast(null)}
        position="top"
      />
    </View>
  );
}
