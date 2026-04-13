/**
 * Google / Facebook OAuth buttons — native (Expo): native modules when available.
 */
import React, { useState, useCallback } from "react";

import { View, Pressable, Text, StyleSheet, ActivityIndicator, I18nManager } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import type { OAuthResult } from "@/services/oauth.service";
import {
  loginWithGoogleNative,
  loginWithFacebookFromUi,
} from "@/services/oauth.service";

export interface OAuthButtonsProps {
  onSuccess: (result: OAuthResult) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}

function trKey(t: (k: string) => string, msg: string): string {
  if (msg.startsWith("errors.") || msg.startsWith("auth.")) {
    return t(msg);
  }
  return msg;
}

export function OAuthButtons({ onSuccess, onError, disabled }: OAuthButtonsProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<"google" | "facebook" | null>(null);
  const isRTL = I18nManager.isRTL;

  const runGoogle = useCallback(async () => {
    try {
      setBusy("google");
      const r = await loginWithGoogleNative();
      onSuccess(r);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "auth.oauth.google_error";
      onError(trKey(t, msg));
    } finally {
      setBusy(null);
    }
  }, [onSuccess, onError, t]);

  const runFacebook = useCallback(async () => {
    try {
      setBusy("facebook");
      const r = await loginWithFacebookFromUi();
      onSuccess(r);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "auth.oauth.facebook_error";
      onError(trKey(t, msg));
    } finally {
      setBusy(null);
    }
  }, [onSuccess, onError, t]);

  const dim = !!busy || disabled;

  return (
    <View style={[styles.row, isRTL && styles.rowRTL]}>
      <Pressable
        style={[styles.btn, dim && styles.btnDim]}
        onPress={() => void runGoogle()}
        disabled={dim}
        accessibilityRole="button"
        accessibilityLabel={t("auth.oauth.google_button")}
        accessibilityState={{ busy: busy === "google" }}
      >
        {busy === "google" ? (
          <ActivityIndicator color="#4285F4" />
        ) : (
          <MaterialCommunityIcons name="google" size={22} color="#4285F4" />
        )}
        <Text style={[styles.btnText, isRTL && styles.btnTextRTL]}>
          {busy === "google" ? t("common.loading") : t("auth.oauth.google_button")}
        </Text>
      </Pressable>

      <Pressable
        style={[styles.btn, dim && styles.btnDim]}
        onPress={() => void runFacebook()}
        disabled={dim}
        accessibilityRole="button"
        accessibilityLabel={t("auth.oauth.facebook_button")}
        accessibilityState={{ busy: busy === "facebook" }}
      >
        {busy === "facebook" ? (
          <ActivityIndicator color="#1877F2" />
        ) : (
          <MaterialCommunityIcons name="facebook" size={22} color="#1877F2" />
        )}
        <Text style={[styles.btnText, isRTL && styles.btnTextRTL]}>
          {busy === "facebook" ? t("common.loading") : t("auth.oauth.facebook_button")}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, flexWrap: "wrap" },
  rowRTL: { flexDirection: "row-reverse" },
  btn: {
    flex: 1,
    minWidth: 140,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#fff",
    gap: 8,
  },
  btnDim: { opacity: 0.65 },
  btnText: { fontSize: 15, fontWeight: "600", color: "#475569", marginLeft: 4 },
  btnTextRTL: { marginLeft: 0, marginRight: 4 },
});
