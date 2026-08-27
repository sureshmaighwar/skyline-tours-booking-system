/**
 * Login page: Stayline branding, validation, auth service, toast errors, redirect.
 * Professional UI with section card and animations. Multi-language and RTL support.
 */
import React, { useState, useEffect, createElement } from "react";

import {
  View,
  Text,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  I18nManager,
  StyleSheet,
  Image,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { OAuthButtons } from "@/components/auth/OAuthButtons";
import { Header } from "@/components/layout/Header";
import { Input, Button, Toast, FadeInView } from "@/components/ui";
import { brandLogoHorizontal } from "@/constants/brandAssets";
import { login as apiLogin, type LoginSuccess } from "@/services/auth.service";
import type { AuthState } from "@/shared";
import { useAuthStore } from "@/store/authStore";
import { getAuthenticatedHomeRoute } from "@/config/dashboard.config";
import { validateLogin } from "@/validators/auth.validator";

const REMEMBER_EMAIL_KEY = "stayline_remember_email";

type LoginFormShellProps = {
  children: React.ReactNode;
  /** Web: wraps fields in <form> so password managers / Chromium a11y are satisfied */
  onSubmitForm?: () => void | Promise<void>;
};

function NativeLoginFormShell({ children }: LoginFormShellProps) {
  return <>{children}</>;
}

function WebLoginFormShell({ children, onSubmitForm }: LoginFormShellProps) {
  return createElement(
    "form",
    {
      onSubmit: (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        void onSubmitForm?.();
      },
      style: { width: "100%", flex: 1, display: "flex", flexDirection: "column" },
    },
    children
  );
}

const FormWrapper = Platform.OS === "web" ? WebLoginFormShell : NativeLoginFormShell;

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ returnTo?: string }>();
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; variant: "error" | "success" } | null>(null);

  const token = useAuthStore((s: AuthState) => s.token);
  const loginStore = useAuthStore((s: AuthState) => s.login);
  const setLoading = useAuthStore((s: AuthState) => s.setLoading);
  const setError = useAuthStore((s: AuthState) => s.setError);
  const loading = useAuthStore((s: AuthState) => s.loading);

  const isRTL = I18nManager.isRTL;

  const user = useAuthStore((s: AuthState) => s.user);
  useEffect(() => {
    if (token && user) {
      router.replace((params.returnTo as any) || (getAuthenticatedHomeRoute(user) as any));
    }
  }, [token, user, router, params.returnTo]);

  useEffect(() => {
    AsyncStorage.getItem(REMEMBER_EMAIL_KEY).then((saved) => {
      if (saved) {
        setEmail(saved);
        setRememberMe(true);
      }
    });
  }, []);

  const handleLogin = async () => {
    setEmailError(null);
    setPasswordError(null);
    setError(null);

    const validation = validateLogin({ email, password });
    if (!validation.success) {
      setEmailError(validation.errors.email ?? null);
      setPasswordError(validation.errors.password ?? null);
      setToast({ message: t("errors.validation_error"), variant: "error" });
      return;
    }

    setLoading(true);
    try {
      const result = await apiLogin({
        email: validation.data.email,
        password: validation.data.password,
      });
      if ("requiresPasswordReset" in result && result.requiresPasswordReset) {
        setToast({
          message:
            result.message ||
            t("auth.booking_import_reset_hint", {
              defaultValue:
                "Check your email for a password reset link to finish setting up your account.",
            }),
          variant: "success",
        });
        router.push({
          pathname: "/(auth)/force-password-reset",
          params: { email: result.email },
        } as any);
        return;
      }
      const { user, token: accessToken } = result as LoginSuccess;
      loginStore(user, accessToken);
      if (rememberMe) {
        await AsyncStorage.setItem(REMEMBER_EMAIL_KEY, validation.data.email);
      } else {
        await AsyncStorage.removeItem(REMEMBER_EMAIL_KEY);
      }
      router.replace((params.returnTo as any) || (getAuthenticatedHomeRoute(user) as any));
    } catch (err: any) {
      const messageKey = err?.message || "errors.server_error";
      const message = messageKey.startsWith("errors.") ? t(messageKey) : messageKey;
      setError(messageKey);
      setToast({ message, variant: "error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Header showBack title={t("auth.sign_in")} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.logoRow}>
          <View style={[styles.logoCard, isRTL && styles.logoInnerRTL]}>
            <Image source={brandLogoHorizontal} style={styles.logoImage} resizeMode="contain" accessibilityIgnoresInvertColors />
          </View>
        </View>

        <View style={styles.hero}>
          <Text style={styles.heroTitle}>{t("auth.welcome_back")}</Text>
          <Text style={styles.heroSubtitle}>{t("auth.sign_in_subtitle")}</Text>
        </View>

        <FormWrapper onSubmitForm={handleLogin}>
          <FadeInView style={styles.formCard} reduceMotion={Platform.OS === "web"}>
            <Input
              label={t("auth.email")}
              placeholder={t("auth.email_placeholder")}
              value={email}
              onChangeText={(text) => { setEmail(text); setEmailError(null); }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              error={emailError ? t(emailError) : undefined}
              leftIcon={<MaterialCommunityIcons name="email-outline" size={22} color="#6b7280" />}
              accessibilityLabel={t("auth.email")}
              containerClassName="mb-1"
            />

            <Input
              label={t("auth.password")}
              placeholder={t("auth.password_placeholder")}
              value={password}
              onChangeText={(text) => { setPassword(text); setPasswordError(null); }}
              secureTextEntry
              autoComplete="current-password"
              error={passwordError ? t(passwordError) : undefined}
              leftIcon={<MaterialCommunityIcons name="lock-outline" size={22} color="#6b7280" />}
              accessibilityLabel={t("auth.password")}
              accessibilityLabelPasswordVisible={t("auth.password")}
              accessibilityLabelPasswordHidden={t("auth.password")}
            />

            <View style={[styles.rowBetween, isRTL && styles.rowBetweenRTL]}>
              <Pressable
                onPress={() => setRememberMe((v) => !v)}
                style={[styles.checkboxRow, isRTL && styles.checkboxRowRTL]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: rememberMe }}
                accessibilityLabel={t("auth.remember_me")}
              >
                <View style={[styles.checkbox, rememberMe && styles.checkboxChecked, isRTL && styles.checkboxRTL]}>
                  {rememberMe && <MaterialCommunityIcons name="check" size={14} color="#fff" />}
                </View>
                <Text style={styles.checkboxLabel}>{t("auth.remember_me")}</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push("/(auth)/forgot-password")}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
                accessibilityRole="link"
                accessibilityLabel={t("auth.forgot_password")}
              >
                <Text style={styles.linkText}>{t("auth.forgot_password")}</Text>
              </Pressable>
            </View>

            <Button
              title={t("auth.sign_in")}
              onPress={handleLogin}
              isLoading={loading}
              variant="primary"
              className="w-full mb-4"
              accessibilityLabel={t("auth.sign_in")}
              accessibilityHint={t("auth.sign_in_subtitle")}
            />

            <View style={[styles.dividerRow, isRTL && styles.dividerRowRTL]}>
              <View style={styles.divider} />
              <Text style={styles.dividerText}>{t("auth.or_continue_with")}</Text>
              <View style={styles.divider} />
            </View>

            <OAuthButtons
              disabled={loading}
              onSuccess={({ user, access }) => {
                loginStore(user, access);
                router.replace((params.returnTo as any) || (getAuthenticatedHomeRoute(user) as any));
              }}
              onError={(message) => {
                setToast({ message, variant: "error" });
              }}
            />

            <View style={[styles.footerRow, isRTL && styles.footerRowRTL]}>
              <Text style={styles.footerLabel}>{t("auth.no_account")} </Text>
              <Pressable
                onPress={() => router.push("/(auth)/register")}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
                accessibilityRole="link"
                accessibilityLabel={t("auth.sign_up")}
              >
                <Text style={styles.footerLink}>{t("auth.sign_up")}</Text>
              </Pressable>
            </View>
          </FadeInView>
        </FormWrapper>
      </ScrollView>

      <Toast
        message={toast?.message ?? ""}
        variant={toast?.variant ?? "error"}
        visible={!!toast}
        onDismiss={() => setToast(null)}
        position="bottom"
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f1f5f9" },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40 },
  logoRow: { alignItems: "center", marginBottom: 24 },
  logoCard: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
    maxWidth: 320,
    width: "100%",
  },
  logoInnerRTL: { alignSelf: "stretch" },
  logoImage: { width: 260, height: 72 },
  hero: { marginBottom: 24 },
  heroTitle: { fontSize: 22, fontWeight: "700", color: "#0f172a", textAlign: "center", marginBottom: 8 },
  heroSubtitle: { fontSize: 15, color: "#64748b", textAlign: "center" },
  formCard: {
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingVertical: 24,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(0,0,0,0.06)" } : { elevation: 3 }),
  },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 24 },
  rowBetweenRTL: { flexDirection: "row-reverse" },
  checkboxRow: { flexDirection: "row", alignItems: "center" },
  checkboxRowRTL: { flexDirection: "row-reverse" },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#1e40af",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  checkboxRTL: { marginRight: 0, marginLeft: 10 },
  checkboxChecked: { backgroundColor: "#1e40af" },
  checkboxLabel: { fontSize: 15, color: "#475569" },
  linkText: { fontSize: 15, fontWeight: "600", color: "#1e40af" },
  dividerRow: { flexDirection: "row", alignItems: "center", marginVertical: 24 },
  dividerRowRTL: { flexDirection: "row-reverse" },
  divider: { flex: 1, height: 1, backgroundColor: "#e2e8f0" },
  dividerText: { fontSize: 13, color: "#94a3b8", paddingHorizontal: 16 },
  footerRow: { flexDirection: "row", justifyContent: "center", marginTop: 28 },
  footerRowRTL: { flexDirection: "row-reverse" },
  footerLabel: { fontSize: 15, color: "#64748b" },
  footerLink: { fontSize: 15, fontWeight: "700", color: "#1e40af" },
});
