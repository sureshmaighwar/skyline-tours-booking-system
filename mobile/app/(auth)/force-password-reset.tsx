/**
 * Shown after login when a Booking.com–imported account must set a password.
 * Reuses forgot-password API (same privacy-preserving 200 response).
 */
import React, { useState, useEffect } from "react";

import {
  View,
  Text,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  I18nManager,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Header } from "@/components/layout/Header";
import { Input, Button, Toast } from "@/components/ui";
import { forgotPassword as apiForgotPassword } from "@/services/auth.service";
import { validateForgotPassword } from "@/validators/auth.validator";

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

export default function ForcePasswordResetScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [toast, setToast] = useState<{ message: string; variant: "error" | "success" } | null>(null);

  const isRTL = I18nManager.isRTL;

  useEffect(() => {
    const e = typeof params.email === "string" ? params.email : "";
    if (e) setEmail(e);
  }, [params.email]);

  const handleSend = async () => {
    setEmailError(null);
    const validation = validateForgotPassword({ email });
    if (!validation.success) {
      setEmailError(validation.errors.email ?? null);
      setToast({ message: t("errors.validation_error"), variant: "error" });
      return;
    }
    setLoading(true);
    try {
      await apiForgotPassword(validation.data.email);
      setSent(true);
      setToast({ message: t("auth.reset_link_sent"), variant: "success" });
    } catch (err: unknown) {
      const messageKey = (err as { message?: string })?.message || "errors.server_error";
      const message = messageKey.startsWith("errors.") ? t(messageKey) : messageKey;
      setToast({ message, variant: "error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: "#f9fafb" }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Header showBack title={t("auth.set_password", { defaultValue: "Set your password" })} />
      <ScrollView
        contentContainerStyle={{ padding: 24, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text
          style={{
            fontSize: 22,
            fontWeight: "700",
            color: "#1e3a8a",
            marginBottom: 8,
            textAlign: isRTL ? "right" : "left",
          }}
        >
          {t("auth.verify_imported_account", { defaultValue: "Verify your account" })}
        </Text>
        <Text
          style={{
            fontSize: 15,
            color: "#6b7280",
            lineHeight: 22,
            marginBottom: 20,
            textAlign: isRTL ? "right" : "left",
          }}
        >
          {t("auth.booking_import_explain", {
            defaultValue:
              "For security, Booking.com–imported guests must set their own password. Enter your email to receive a reset link.",
          })}
        </Text>

        <FormWrapper onSubmit={handleSend}>
          {!sent ? (
            <>
              <Input
                label={t("auth.email")}
                placeholder={t("auth.email_placeholder")}
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  setEmailError(null);
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                error={emailError ? t(emailError) : undefined}
                leftIcon={<MaterialCommunityIcons name="email-outline" size={22} color="#6b7280" />}
              />
              <Button
                title={loading ? t("common.sending", { defaultValue: "Sending…" }) : t("auth.send_reset_link")}
                onPress={handleSend}
                isLoading={loading}
                className="mt-4"
              />
            </>
          ) : (
            <View style={{ alignItems: "center", paddingVertical: 16 }}>
              <MaterialCommunityIcons name="email-check-outline" size={56} color="#1e3a8a" />
              <Text style={{ fontSize: 17, fontWeight: "600", color: "#111827", marginTop: 12, textAlign: "center" }}>
                {t("auth.check_email_title", { defaultValue: "Check your email" })}
              </Text>
              <Text style={{ fontSize: 15, color: "#6b7280", marginTop: 8, textAlign: "center", lineHeight: 22 }}>
                {t("auth.reset_link_sent")}
              </Text>
              <Pressable onPress={() => router.replace("/(auth)/login")} style={{ marginTop: 24 }}>
                <Text style={{ color: "#1e3a8a", fontWeight: "600", fontSize: 16 }}>{t("auth.back_to_sign_in")}</Text>
              </Pressable>
            </View>
          )}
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
