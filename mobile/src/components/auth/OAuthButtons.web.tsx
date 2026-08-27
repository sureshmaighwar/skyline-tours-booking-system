/**
 * Google / Facebook OAuth — web (Expo web): `useGoogleLogin` (implicit access_token) + Facebook browser OAuth.
 */
import React, { useState, useCallback, useMemo } from "react";

import { View, Pressable, Text, StyleSheet, ActivityIndicator, I18nManager, Platform } from "react-native";

import { useGoogleLogin } from "@react-oauth/google";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import type { OAuthResult } from "@/services/oauth.service";
import {
  loginWithGoogleAccessToken,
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

function showOAuthConsoleHint(): boolean {
  if (typeof __DEV__ !== "undefined" && __DEV__) return true;
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  const h = window.location.hostname;
  return h === "localhost" || h === "127.0.0.1";
}

export function OAuthButtons({ onSuccess, onError, disabled }: OAuthButtonsProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<"google" | "facebook" | null>(null);
  const isRTL = I18nManager.isRTL;
  const showDevHint = useMemo(() => showOAuthConsoleHint(), []);

  const googleLogin = useGoogleLogin({
    flow: "implicit",
    scope: "openid email profile",
    onError: (tokenError) => {
      setBusy(null);
      const err = String(tokenError?.error ?? "");
      const desc = String(tokenError?.error_description ?? "");
      if (
        err === "redirect_uri_mismatch" ||
        desc.toLowerCase().includes("redirect_uri") ||
        desc.toLowerCase().includes("redirect uri")
      ) {
        onError(t("auth.oauth.google_redirect_uri_help"));
        return;
      }
      onError(t("auth.oauth.google_error"));
    },
    onNonOAuthError: () => {
      setBusy(null);
    },
    onSuccess: async (tokenResponse) => {
      const at = tokenResponse.access_token;
      if (!at) {
        onError(t("auth.oauth.google_error"));
        return;
      }
      try {
        setBusy("google");
        const r = await loginWithGoogleAccessToken(at);
        onSuccess(r);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "auth.oauth.google_error";
        onError(trKey(t, msg));
      } finally {
        setBusy(null);
      }
    },
  });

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
        onPress={() => {
          setBusy("google");
          googleLogin();
        }}
        disabled={dim}
        accessibilityRole="button"
        accessibilityLabel={t("auth.oauth.google_button")}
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

      {showDevHint ? <Text style={styles.hint}>{t("auth.oauth.web_native_hint")}</Text> : null}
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
  hint: {
    width: "100%",
    fontSize: 11,
    color: "#94a3b8",
    textAlign: "center",
    marginTop: 8,
    lineHeight: 16,
  },
});
