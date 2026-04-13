/**
 * Forgot Password: email input, send reset link, success message, back to login.
 * Stayline branding, i18n, RTL.
 */
import React, { useState, useEffect } from "react";

import { View, Text, ScrollView, KeyboardAvoidingView, Platform, Pressable, I18nManager } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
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

const SUCCESS_AUTO_HIDE_MS = 5000;

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [toast, setToast] = useState<{ message: string; variant: "error" | "success" } | null>(null);

  const isRTL = I18nManager.isRTL;

  useEffect(() => {
    if (!sent) return;
    const id = setTimeout(() => setSent(false), SUCCESS_AUTO_HIDE_MS);
    return () => clearTimeout(id);
  }, [sent]);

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
    } catch (err: any) {
      const messageKey = err?.message || "errors.server_error";
      const message = messageKey.startsWith("errors.") ? t(messageKey) : messageKey;
      setToast({ message, variant: "error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-gray-50"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Header showBack title={t("auth.forgot_password")} />
      <ScrollView
        className="flex-1 px-6 pt-6"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <View className="items-center mb-8">
          <View
            className="flex-row items-center justify-center"
            style={isRTL ? { flexDirection: "row-reverse" } : undefined}
          >
            <MaterialCommunityIcons name="window-closed-variant" size={40} color="#1e40af" />
            <Text className="text-2xl font-bold text-primary ml-2 mr-2">
              Stay<Text className="text-accent">l</Text>ine
            </Text>
          </View>
        </View>

        <View className="mb-8">
          <Text className="text-2xl font-bold text-primary mb-2 text-center">
            {t("auth.forgot_password")}
          </Text>
          <Text className="text-gray-500 text-center text-base">
            {t("auth.forgot_password_subtitle")}
          </Text>
        </View>

        <FormWrapper onSubmit={handleSend}>
          <View className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            {sent ? (
              <View className="py-4 items-center" style={isRTL && { flexDirection: "row-reverse", justifyContent: "center" }}>
                <MaterialCommunityIcons name="email-check-outline" size={48} color="#2e7d32" />
                <Text className="text-success text-center mt-2 text-base">
                  {t("auth.reset_link_sent")}
                </Text>
              </View>
            ) : (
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
                containerClassName="mb-4"
              />
            )}

            <Button
              title={sent ? t("auth.reset_link_sent") : t("auth.send_reset_link")}
              onPress={handleSend}
              isLoading={loading}
              disabled={loading || sent}
              variant="primary"
              className="w-full mb-4"
              accessibilityLabel={t("auth.send_reset_link")}
            />

            <Pressable
              onPress={() => router.replace("/(auth)/login")}
              className="py-3 items-center"
              accessibilityRole="link"
              accessibilityLabel={t("auth.back_to_sign_in")}
            >
              <Text className="text-primary font-medium">{t("auth.back_to_sign_in")}</Text>
            </Pressable>
          </View>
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
