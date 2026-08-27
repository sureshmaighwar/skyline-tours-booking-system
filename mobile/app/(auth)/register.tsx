/**
 * Register page: Stayline branding, validation, password strength, terms, verify-email flow.
 * Real-time validation for password, email, and phone. Professional UI with animations.
 */
import React, { useState, useCallback, useEffect } from "react";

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
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { OAuthButtons } from "@/components/auth/OAuthButtons";
import { Header } from "@/components/layout/Header";
import { Input, Button, Toast, PhoneInput, FadeInView } from "@/components/ui";
import { COUNTRIES, DEFAULT_COUNTRY } from "@/data/countries";
import { register as apiRegister } from "@/services/auth.service";
import { linkGuestReservationToAccount } from "@/services/reservations.service";
import type { AuthState } from "@/shared";
import { useAuthStore } from "@/store/authStore";
import { trackEvent } from "@/utils/analytics";
import { validateRegister, getPasswordStrength } from "@/validators/auth.validator";
import { getAuthenticatedHomeRoute } from "@/config/dashboard.config";
import { brandLogoHorizontal } from "@/constants/brandAssets";

const FormWrapper =
  Platform.OS === "web"
    ? ({
        children,
        onSubmit,
      }: {
        children: React.ReactNode;
        onSubmit: () => void;
      }) => (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          style={{ flex: 1, display: "flex", flexDirection: "column" }}
        >
          {children}
        </form>
      )
    : ({ children }: { children: React.ReactNode }) => <>{children}</>;

export default function RegisterScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    email?: string;
    bookingReference?: string;
    reservationReference?: string;
    guestEmail?: string;
  }>();
  const { t } = useTranslation();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(params.email ?? "");
  const [dialCode, setDialCode] = useState(DEFAULT_COUNTRY.dialCode);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [termsAgree, setTermsAgree] = useState(false);
  const [marketingEmails, setMarketingEmails] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [toast, setToast] = useState<{ message: string; variant: "error" | "success" } | null>(null);

  const loginStore = useAuthStore((s: AuthState) => s.login);
  const setError = useAuthStore((s: AuthState) => s.setError);
  const setLoading = useAuthStore((s: AuthState) => s.setLoading);
  const loading = useAuthStore((s: AuthState) => s.loading);
  const isRTL = I18nManager.isRTL;

  const strength = getPasswordStrength(password);
  const strengthLabel = t(`auth.password_strength_${strength}`);
  const strengthColor = strength === "weak" ? "#d32f2f" : strength === "medium" ? "#ed6c02" : "#2e7d32";

  // Password requirements for real-time checklist
  const passwordReqs = {
    min: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /\d/.test(password),
    special: /[!@#$%^&*(),.?":{}|<>_\-+=[\]\\/'`~]/.test(password),
  };

  // Real-time email validation (debounced; only after user typed enough to look like an email)
  useEffect(() => {
    if (!email.trim() || email.trim().length < 5) {
      setErrors((e) => ({ ...e, email: null }));
      return;
    }
    const tid = setTimeout(() => {
      const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
      setErrors((e) => ({ ...e, email: valid ? null : "errors.invalid_email" }));
    }, 500);
    return () => clearTimeout(tid);
  }, [email]);

  // Real-time phone validation (when user types)
  const validatePhone = useCallback((value: string, code: string) => {
    const digits = value.replace(/\D/g, "");
    if (digits.length === 0) return null;
    if (digits.length < 8 || digits.length > 15) return "errors.phone_invalid";
    return null;
  }, []);
  useEffect(() => {
    if (!phone.trim()) {
      setErrors((e) => ({ ...e, phone: null }));
      return;
    }
    const err = validatePhone(phone, dialCode);
    setErrors((e) => ({ ...e, phone: err }));
  }, [phone, dialCode, validatePhone]);

  const handleRegister = async () => {
    setErrors({});
    setError(null);

    const fullPhone = phone.trim() ? `${dialCode}${phone.trim().replace(/^\s+|\s+$/g, "")}` : undefined;
    const validation = validateRegister({
      full_name: fullName.trim(),
      email: email.trim(),
      phone: fullPhone,
      password,
      confirm_password: confirmPassword,
      terms_agree: termsAgree,
      marketing_emails: marketingEmails,
    });

    if (!validation.success) {
      const errMap: Record<string, string | null> = {};
      (Object.keys(validation.errors) as (keyof typeof validation.errors)[]).forEach((k) => {
        errMap[k] = validation.errors[k] ?? null;
      });
      setErrors(errMap);
      setToast({ message: t("errors.validation_error"), variant: "error" });
      return;
    }

    setLoading(true);
    try {
      const countryFromDial = COUNTRIES.find((c) => c.dialCode === dialCode);
      const result = await apiRegister({
        full_name: validation.data.full_name,
        email: validation.data.email,
        phone: validation.data.phone || undefined,
        phone_country_code: countryFromDial?.code,
        password: validation.data.password,
        terms_agree: validation.data.terms_agree,
        marketing_emails: validation.data.marketing_emails,
      });

      setLoading(false);

      if (result.requiresVerification) {
        setToast({ message: t("auth.registration_success_verify"), variant: "success" });
        setFullName("");
        setEmail("");
        setPhone("");
        setPassword("");
        setConfirmPassword("");
        setErrors({});
        router.replace({
          pathname: "/(auth)/verify-email",
          params: { email: result.email || validation.data.email },
        });
      } else {
        setToast({ message: t("auth.registration_success"), variant: "success" });
        setFullName("");
        setEmail("");
        setPhone("");
        setPassword("");
        setConfirmPassword("");
        setErrors({});
        loginStore(result.user, result.token);
        const resRef = params.reservationReference ?? params.bookingReference;
        if (resRef && (params.guestEmail || validation.data.email)) {
          try {
            await linkGuestReservationToAccount({
              reservation_reference: String(resRef),
              guest_email: String(params.guestEmail || validation.data.email).trim().toLowerCase(),
            });
            trackEvent("guest_to_account_conversion_linked", {
              reservation_reference: String(resRef),
            });
          } catch (linkErr: any) {
            trackEvent("guest_to_account_conversion_link_failed", {
              reservation_reference: String(resRef),
              message: linkErr?.message ?? "unknown",
            });
          }
        }
        router.replace("/(tabs)");
      }
    } catch (err: any) {
      setLoading(false);
      const messageKey = err?.message || "errors.server_error";
      const message = messageKey.startsWith("errors.") ? t(messageKey) : messageKey;
      setError(messageKey);
      setToast({ message, variant: "error" });
      if (messageKey === "errors.email_exists") {
        setErrors((e) => ({ ...e, email: "errors.email_exists" }));
      } else if (messageKey === "errors.phone_exists") {
        setErrors((e) => ({ ...e, phone: "errors.phone_exists" }));
      } else if (messageKey === "errors.phone_invalid") {
        setErrors((e) => ({ ...e, phone: "errors.phone_invalid" }));
      } else if (messageKey === "errors.weak_password") {
        setErrors((e) => ({ ...e, password: "errors.weak_password" }));
      } else if (messageKey === "errors.validation_failed") {
        setToast({ message: t("errors.validation_error"), variant: "error" });
      }
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Header showBack title={t("auth.create_account")} />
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
          <Text style={styles.heroTitle}>{t("auth.create_account")}</Text>
          <Text style={styles.heroSubtitle}>{t("auth.register_subtitle")}</Text>
        </View>

        <FormWrapper onSubmit={handleRegister}>
          <FadeInView style={styles.formCard}>
            <Input
              label={t("auth.full_name")}
              placeholder={t("auth.full_name_placeholder")}
              value={fullName}
              onChangeText={(text) => { setFullName(text); setErrors((e) => ({ ...e, full_name: null })); }}
              autoCapitalize="words"
              autoComplete="name"
              error={errors.full_name ? t(errors.full_name) : undefined}
              leftIcon={<MaterialCommunityIcons name="account-outline" size={22} color="#6b7280" />}
              accessibilityLabel={t("auth.full_name")}
              containerClassName="mb-1"
            />

            <Input
              label={t("auth.email")}
              placeholder={t("auth.email_placeholder")}
              value={email}
              onChangeText={(text) => { setEmail(text); setErrors((e) => ({ ...e, email: null })); }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              error={errors.email ? t(errors.email) : undefined}
              leftIcon={<MaterialCommunityIcons name="email-outline" size={22} color="#6b7280" />}
              accessibilityLabel={t("auth.email")}
              containerClassName="mb-1"
            />

            <PhoneInput
              label={t("auth.phone")}
              value={phone}
              dialCode={dialCode}
              onDialCodeChange={(code) => {
                setDialCode(code);
                setErrors((e) => ({ ...e, phone: null }));
              }}
              onChangeText={(text) => {
                setPhone(text);
                setErrors((e) => ({ ...e, phone: null }));
              }}
              placeholder={t("auth.phone_placeholder")}
              error={errors.phone ? t(errors.phone) : undefined}
              accessibilityLabel={t("auth.phone")}
            />

            <Input
              label={t("auth.password")}
              placeholder={t("auth.password_create_placeholder")}
              value={password}
              onChangeText={(text) => { setPassword(text); setErrors((e) => ({ ...e, password: null })); }}
              secureTextEntry
              autoComplete="new-password"
              error={errors.password ? t(errors.password) : undefined}
              leftIcon={<MaterialCommunityIcons name="lock-outline" size={22} color="#6b7280" />}
              accessibilityLabel={t("auth.password")}
              containerClassName="mb-1"
            />
            {password.length > 0 && (
              <>
                <View style={[styles.strengthRow, isRTL && styles.strengthRowRTL]}>
                  <View style={styles.strengthBar}>
                    <View style={[styles.strengthFill, { width: `${strength === "weak" ? 33 : strength === "medium" ? 66 : 100}%`, backgroundColor: strengthColor }]} />
                  </View>
                  <Text style={[styles.strengthLabel, { color: strengthColor }]}>{strengthLabel}</Text>
                </View>
                <View style={styles.passwordReqs}>
                  <Text style={styles.passwordReqsTitle}>{t("auth.password_req_title")}</Text>
                  {(["min", "upper", "lower", "number", "special"] as const).map((key) => (
                    <View key={key} style={[styles.passwordReqRow, isRTL && styles.passwordReqRowRTL]}>
                      <MaterialCommunityIcons
                        name={passwordReqs[key] ? "check-circle" : "circle-outline"}
                        size={18}
                        color={passwordReqs[key] ? "#16a34a" : "#94a3b8"}
                        style={isRTL ? { marginLeft: 8 } : { marginRight: 8 }}
                      />
                      <Text style={[styles.passwordReqText, { color: passwordReqs[key] ? "#16a34a" : "#64748b" }]}>
                        {t(`auth.password_req_${key}`)}
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            <Input
              label={t("auth.confirm_password")}
              placeholder={t("auth.confirm_password_placeholder")}
              value={confirmPassword}
              onChangeText={(text) => { setConfirmPassword(text); setErrors((e) => ({ ...e, confirm_password: null })); }}
              secureTextEntry
              autoComplete="new-password"
              error={errors.confirm_password ? t(errors.confirm_password) : undefined}
              leftIcon={<MaterialCommunityIcons name="lock-outline" size={22} color="#6b7280" />}
              accessibilityLabel={t("auth.confirm_password")}
              containerClassName="mb-1"
            />

            <Pressable
              onPress={() => setTermsAgree((v) => !v)}
              style={[styles.checkboxRowStart, isRTL && styles.checkboxRowStartRTL]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: termsAgree }}
              accessibilityLabel={t("auth.terms_agree")}
            >
              <View style={[styles.checkbox, termsAgree && styles.checkboxChecked, isRTL && styles.checkboxRTL]}>
                {termsAgree && <MaterialCommunityIcons name="check" size={14} color="#fff" />}
              </View>
              <View style={[styles.termsTextRow, { flexWrap: "wrap" }]}>
                <Text style={styles.termsPrefix}>{t("auth.terms_agree_prefix")}</Text>
                <Pressable
                  onPress={() => router.push("/(tabs)/policies/terms")}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
                  accessibilityRole="link"
                  accessibilityLabel={t("auth.terms_link")}
                >
                  <Text style={styles.termsLink}>{t("auth.terms_link")}</Text>
                </Pressable>
                <Text style={styles.termsPrefix}>{t("auth.terms_and_privacy_mid")}</Text>
                <Pressable
                  onPress={() => router.push("/(tabs)/policies/privacy")}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
                  accessibilityRole="link"
                  accessibilityLabel={t("auth.privacy_link_label")}
                >
                  <Text style={styles.termsLink}>{t("auth.privacy_link_label")}</Text>
                </Pressable>
              </View>
              {errors.terms_agree ? <Text style={styles.errorText}>{t(errors.terms_agree)}</Text> : null}
            </Pressable>

            <Pressable
              onPress={() => setMarketingEmails((v) => !v)}
              style={[styles.checkboxRow, isRTL && styles.checkboxRowRTL]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: marketingEmails }}
              accessibilityLabel={t("auth.marketing_emails")}
            >
              <View style={[styles.checkbox, marketingEmails && styles.checkboxChecked, isRTL && styles.checkboxRTL]}>
                {marketingEmails && <MaterialCommunityIcons name="check" size={14} color="#fff" />}
              </View>
              <Text style={styles.checkboxLabel}>{t("auth.marketing_emails")}</Text>
            </Pressable>

            <Button
              title={t("auth.sign_up")}
              onPress={handleRegister}
              isLoading={loading}
              variant="primary"
              className="w-full mb-4"
              accessibilityLabel={t("auth.sign_up")}
              accessibilityHint={t("auth.register_subtitle")}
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
                const resRef = params.reservationReference ?? params.bookingReference;
                const email = String(params.guestEmail || user.email || "").trim().toLowerCase();
                if (resRef && email) {
                  void linkGuestReservationToAccount({
                    reservation_reference: String(resRef),
                    guest_email: email,
                  })
                    .then(() =>
                      trackEvent("guest_to_account_conversion_linked", {
                        reservation_reference: String(resRef),
                      })
                    )
                    .catch((linkErr: { message?: string }) => {
                      trackEvent("guest_to_account_conversion_link_failed", {
                        reservation_reference: String(resRef),
                        message: linkErr?.message ?? "unknown",
                      });
                    });
                }
                router.replace((getAuthenticatedHomeRoute(user) as any) || "/(tabs)");
              }}
              onError={(message) => {
                setToast({ message, variant: "error" });
              }}
            />

            <View style={[styles.footerRow, isRTL && styles.footerRowRTL]}>
              <Text style={styles.footerLabel}>{t("auth.have_account")} </Text>
              <Pressable onPress={() => router.replace("/(auth)/login")} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })} accessibilityRole="link" accessibilityLabel={t("auth.sign_in")}>
                <Text style={styles.footerLink}>{t("auth.sign_in")}</Text>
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
  logoRow: { alignItems: "center", marginBottom: 20 },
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
  hero: { marginBottom: 20 },
  heroTitle: { fontSize: 22, fontWeight: "700", color: "#0f172a", textAlign: "center", marginBottom: 8 },
  heroSubtitle: { fontSize: 14, color: "#64748b", textAlign: "center" },
  dividerRow: { flexDirection: "row", alignItems: "center", marginVertical: 20 },
  dividerRowRTL: { flexDirection: "row-reverse" },
  divider: { flex: 1, height: 1, backgroundColor: "#e2e8f0" },
  dividerText: { fontSize: 13, color: "#94a3b8", paddingHorizontal: 16 },
  formCard: {
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingVertical: 24,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(0,0,0,0.06)" } : { elevation: 3 }),
  },
  strengthRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  strengthRowRTL: { flexDirection: "row-reverse" },
  strengthBar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: "#e2e8f0", marginRight: 10, overflow: "hidden" },
  strengthFill: { height: "100%", borderRadius: 3 },
  strengthLabel: { fontSize: 12 },
  passwordReqs: { marginTop: 12, marginBottom: 16, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: "#f8fafc", borderRadius: 12, borderWidth: 1, borderColor: "#e2e8f0" },
  passwordReqsTitle: { fontSize: 12, fontWeight: "600", color: "#64748b", marginBottom: 8 },
  passwordReqRow: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  passwordReqRowRTL: { flexDirection: "row-reverse" },
  passwordReqText: { fontSize: 13 },
  checkboxRow: { flexDirection: "row", alignItems: "center", marginBottom: 24 },
  checkboxRowRTL: { flexDirection: "row-reverse" },
  checkboxRowStart: { flexDirection: "row", alignItems: "flex-start", marginBottom: 12 },
  checkboxRowStartRTL: { flexDirection: "row-reverse" },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#1e40af",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    marginTop: 2,
  },
  checkboxRTL: { marginRight: 0, marginLeft: 10 },
  checkboxChecked: { backgroundColor: "#1e40af" },
  checkboxLabel: { fontSize: 15, color: "#475569", flex: 1 },
  termsTextRow: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  termsPrefix: { fontSize: 14, color: "#475569" },
  termsLink: { fontSize: 14, fontWeight: "600", color: "#1e40af" },
  errorText: { fontSize: 12, color: "#dc2626", marginTop: 4, width: "100%" },
  footerRow: { flexDirection: "row", justifyContent: "center", marginTop: 20 },
  footerRowRTL: { flexDirection: "row-reverse" },
  footerLabel: { fontSize: 15, color: "#64748b" },
  footerLink: { fontSize: 15, fontWeight: "700", color: "#1e40af" },
});
