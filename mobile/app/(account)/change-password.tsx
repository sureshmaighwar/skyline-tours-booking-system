/**
 * Change password: strength meter, requirements checklist, PUT /auth/change-password/, then re-login.
 */
import React, { useMemo, useState, useRef, useEffect, useCallback } from "react";

import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  I18nManager,
  ActivityIndicator,
  Animated as RNAnimated,
  Platform,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui";
import { FadeInView, SlideUpViewDelayed, AnimatedButton } from "@/components/ui/Animated";
import { colors, spacing, radius, shadows } from "@/components/ui/theme";
import { changePassword, clearTokens } from "@/services/auth.service";
import { useAuthStore } from "@/store/authStore";
import { clearRoomsFilters } from "@/store/roomsStore";

function passwordStrength(pw: string): { score: number; checks: Record<string, boolean> } {
  const checks = {
    len: pw.length >= 8,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    num: /\d/.test(pw),
    special: /[^A-Za-z0-9]/.test(pw),
  };
  const score = Object.values(checks).filter(Boolean).length;
  return { score, checks };
}

export default function ChangePasswordScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const logout = useAuthStore((s) => s.logout);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const shakeX = useRef(new RNAnimated.Value(0)).current;
  const isRTL = I18nManager.isRTL;

  const { score, checks } = useMemo(() => passwordStrength(next), [next]);

  const runShake = useCallback(() => {
    shakeX.setValue(0);
    RNAnimated.sequence([
      RNAnimated.timing(shakeX, { toValue: 10, duration: 40, useNativeDriver: true }),
      RNAnimated.timing(shakeX, { toValue: -10, duration: 40, useNativeDriver: true }),
      RNAnimated.timing(shakeX, { toValue: 8, duration: 40, useNativeDriver: true }),
      RNAnimated.timing(shakeX, { toValue: 0, duration: 40, useNativeDriver: true }),
    ]).start();
  }, [shakeX]);

  useEffect(() => {
    if (!formError) return;
    runShake();
  }, [formError, runShake]);

  const handleSave = async () => {
    setFormError("");
    if (!current.trim()) {
      setFormError(t("profile.current_password_required"));
      return;
    }
    if (score < 5) {
      setFormError(t("profile.password_requirements_hint"));
      return;
    }
    if (next !== confirm) {
      setFormError(t("errors.password_match"));
      return;
    }
    setSaving(true);
    try {
      await changePassword(current, next, confirm);
      await clearTokens();
      clearRoomsFilters();
      logout();
      router.replace({ pathname: "/(auth)/login", params: { message: t("profile.password_changed_relogin") } });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : t("errors.server_error");
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  };

  const reqRow = (ok: boolean, label: string) => (
    <View style={[styles.reqRow, isRTL && styles.rowReverse]}>
      <MaterialCommunityIcons name={ok ? "check-circle" : "circle-outline"} size={20} color={ok ? colors.success : colors.gray400} />
      <Text style={[styles.reqText, ok && styles.reqTextOk]}>{label}</Text>
    </View>
  );

  return (
    <View style={styles.flex}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <FadeInView>
          <RNAnimated.View style={{ transform: [{ translateX: shakeX }] }}>
            <View style={styles.card}>
              <Text style={[styles.title, isRTL && styles.rtl]}>{t("profile.change_password")}</Text>
              <Text style={[styles.sub, isRTL && styles.rtl]}>{t("profile.change_password_sub")}</Text>

              <SlideUpViewDelayed delayMs={60}>
                <Input
                  label={t("profile.current_password")}
                  value={current}
                  onChangeText={setCurrent}
                  secureTextEntry
                  accessibilityLabel={t("profile.current_password")}
                  leftIcon={<MaterialCommunityIcons name="lock-outline" size={22} color={colors.gray500} />}
                />
              </SlideUpViewDelayed>
              <SlideUpViewDelayed delayMs={120}>
                <Input
                  label={t("profile.new_password")}
                  value={next}
                  onChangeText={setNext}
                  secureTextEntry
                  accessibilityLabel={t("profile.new_password")}
                  leftIcon={<MaterialCommunityIcons name="lock-plus-outline" size={22} color={colors.gray500} />}
                />
                <View style={styles.meterBg}>
                  <View style={[styles.meterFill, { width: `${(score / 5) * 100}%`, backgroundColor: score < 3 ? colors.error : score < 5 ? colors.warning : colors.success }]} />
                </View>
              </SlideUpViewDelayed>
              <SlideUpViewDelayed delayMs={180}>
                <Input
                  label={t("auth.confirm_password")}
                  value={confirm}
                  onChangeText={setConfirm}
                  secureTextEntry
                  accessibilityLabel={t("auth.confirm_password")}
                  leftIcon={<MaterialCommunityIcons name="lock-check-outline" size={22} color={colors.gray500} />}
                />
              </SlideUpViewDelayed>

              <Text style={[styles.checkTitle, isRTL && styles.rtl]}>{t("profile.password_rules_title")}</Text>
              {reqRow(checks.len, t("profile.pw_rule_length"))}
              {reqRow(checks.upper, t("profile.pw_rule_upper"))}
              {reqRow(checks.lower, t("profile.pw_rule_lower"))}
              {reqRow(checks.num, t("profile.pw_rule_number"))}
              {reqRow(checks.special, t("profile.pw_rule_special"))}

              {formError ? (
                <View style={styles.errBox} accessibilityRole="alert">
                  <MaterialCommunityIcons name="alert-circle-outline" size={20} color={colors.error} />
                  <Text style={styles.errText}>{formError}</Text>
                </View>
              ) : null}

              <AnimatedButton onPress={handleSave} style={styles.btnWrap} accessibilityRole="button">
                <View style={[styles.primaryBtn, saving && styles.primaryDisabled]}>
                  {saving ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryText}>{t("common.save")}</Text>}
                </View>
              </AnimatedButton>
            </View>
          </RNAnimated.View>
        </FadeInView>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.gray50 },
  scroll: { padding: spacing[4] },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing[5],
    ...shadows.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 8px 28px rgba(0,0,0,0.08)" } as object) : {}),
  },
  title: { fontSize: 20, fontWeight: "800", color: colors.gray900, marginBottom: 6 },
  sub: { fontSize: 14, color: colors.gray600, marginBottom: spacing[4], lineHeight: 20 },
  meterBg: { height: 6, borderRadius: 3, backgroundColor: colors.gray200, marginTop: -8, marginBottom: 16, overflow: "hidden" },
  meterFill: { height: "100%", borderRadius: 3 },
  checkTitle: { fontSize: 13, fontWeight: "700", color: colors.gray700, marginBottom: 10, marginTop: 4 },
  reqRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  reqText: { fontSize: 14, color: colors.gray600, flex: 1 },
  reqTextOk: { color: colors.gray800 },
  errBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: colors.errorLight + "22",
    padding: 12,
    borderRadius: radius.md,
    marginTop: 8,
    marginBottom: 8,
  },
  errText: { flex: 1, color: colors.error, fontWeight: "600", fontSize: 14 },
  btnWrap: { marginTop: spacing[4] },
  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    minHeight: 48,
    ...shadows.sm,
  },
  primaryDisabled: { opacity: 0.75 },
  primaryText: { color: colors.white, fontWeight: "800", fontSize: 16 },
  rtl: { writingDirection: "rtl", textAlign: "right" },
  rowReverse: { flexDirection: "row-reverse" },
});
