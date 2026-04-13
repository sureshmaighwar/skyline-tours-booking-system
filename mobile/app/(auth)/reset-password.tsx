/**
 * Reset Password: token from URL params, new password + confirm, strength indicator, success redirect.
 * Stayline branding, i18n, RTL. Invalid/expired token: show message + link to request new.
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
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { Header } from "@/components/layout/Header";
import { Input, Button, Toast } from "@/components/ui";
import { resetPassword as apiResetPassword } from "@/services/auth.service";
import { validateResetPassword, getPasswordStrength } from "@/validators/auth.validator";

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

const REDIRECT_DELAY_MS = 3000;

export default function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();
  const { t } = useTranslation();
  const token = params.token ?? "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [tokenInvalid, setTokenInvalid] = useState(false);
  const [toast, setToast] = useState<{ message: string; variant: "error" | "success" } | null>(null);

  const isRTL = I18nManager.isRTL;
  const strength = getPasswordStrength(password);
  const strengthLabel = t(`auth.password_strength_${strength}`);
  const strengthColor = strength === "weak" ? "#d32f2f" : strength === "medium" ? "#ed6c02" : "#2e7d32";

  useEffect(() => {
    if (!success) return;
    const id = setTimeout(() => router.replace("/(auth)/login"), REDIRECT_DELAY_MS);
    return () => clearTimeout(id);
  }, [success, router]);

  const handleReset = async () => {
    setErrors({});
    setTokenInvalid(false);
    if (!token.trim()) {
      setTokenInvalid(true);
      setToast({ message: t("auth.reset_link_expired"), variant: "error" });
      return;
    }
    const validation = validateResetPassword({ password, confirm_password: confirmPassword });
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
      await apiResetPassword(token.trim(), validation.data.password);
      setSuccess(true);
      setToast({ message: t("auth.password_reset_success"), variant: "success" });
    } catch (err: any) {
      const messageKey = err?.message || "errors.server_error";
      if (messageKey === "auth.reset_link_expired" || messageKey === "auth.invalid_token") {
        setTokenInvalid(true);
      }
      const message = messageKey.startsWith("auth.") || messageKey.startsWith("errors.") ? t(messageKey) : messageKey;
      setToast({ message, variant: "error" });
    } finally {
      setLoading(false);
    }
  };

  const hasToken = token.trim().length > 0;

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-gray-50"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Header showBack title={t("auth.reset_password")} />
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
            {t("auth.reset_password")}
          </Text>
          <Text className="text-gray-500 text-center text-base">
            {t("auth.reset_password_subtitle")}
          </Text>
        </View>

        {(tokenInvalid || !hasToken) && (
          <View className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 mb-6">
            <View className="items-center mb-4" style={isRTL && { flexDirection: "row-reverse", justifyContent: "center" }}>
              <MaterialCommunityIcons name="link-off" size={40} color="#d32f2f" />
              <Text className="text-error text-center mt-2 text-base">
                {t("auth.reset_link_expired")}
              </Text>
            </View>
            <Button
              title={t("auth.request_new_link")}
              onPress={() => router.replace("/(auth)/forgot-password")}
              variant="primary"
              className="w-full"
              accessibilityLabel={t("auth.request_new_link")}
            />
          </View>
        )}

        {hasToken && !tokenInvalid && !success && (
          <FormWrapper onSubmit={handleReset}>
            <View className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
              <Input
                label={t("auth.new_password")}
                placeholder={t("auth.new_password_placeholder")}
                value={password}
                onChangeText={(text) => { setPassword(text); setErrors((e) => ({ ...e, password: null })); }}
                secureTextEntry
                autoComplete="new-password"
                error={errors.password ? t(errors.password) : undefined}
                leftIcon={<MaterialCommunityIcons name="lock-outline" size={22} color="#6b7280" />}
                accessibilityLabel={t("auth.new_password")}
                containerClassName="mb-1"
              />
              {password.length > 0 && (
                <View className="flex-row items-center mb-2" style={isRTL && { flexDirection: "row-reverse" }}>
                  <View className="flex-1 h-1.5 rounded-full bg-gray-200 mr-2 ml-0">
                    <View
                      className="h-1.5 rounded-full"
                      style={{
                        width: `${strength === "weak" ? 33 : strength === "medium" ? 66 : 100}%`,
                        backgroundColor: strengthColor,
                      }}
                    />
                  </View>
                  <Text className="text-xs" style={{ color: strengthColor }}>{strengthLabel}</Text>
                </View>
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
                containerClassName="mb-6"
              />

              <Button
                title={t("auth.reset_password")}
                onPress={handleReset}
                isLoading={loading}
                disabled={loading}
                variant="primary"
                className="w-full"
                accessibilityLabel={t("auth.reset_password")}
              />
            </View>
          </FormWrapper>
        )}

        {success && (
          <View className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <View className="items-center py-4" style={isRTL && { flexDirection: "row-reverse", justifyContent: "center" }}>
              <MaterialCommunityIcons name="check-circle-outline" size={48} color="#2e7d32" />
              <Text className="text-success text-center mt-2 text-base">
                {t("auth.password_reset_success")}
              </Text>
              <Text className="text-gray-500 text-center text-sm mt-1">
                {t("auth.back_to_sign_in")}...
              </Text>
            </View>
          </View>
        )}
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
