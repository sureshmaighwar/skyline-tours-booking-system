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
  Pressable,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui";
import { FadeInView, SlideUpViewDelayed } from "@/components/ui/Animated";
import { colors, spacing, radius, shadows, typography } from "@/components/ui/theme";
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
  const { width } = useWindowDimensions();
  const maxCard = Math.min(560, Math.max(320, width - spacing[4] * 2));

  const { score, checks } = useMemo(() => passwordStrength(next), [next]);

  const strengthLabelKey = useMemo(() => {
    if (!next.length) return null as string | null;
    if (score <= 2) return "auth.password_strength_weak";
    if (score <= 4) return "auth.password_strength_medium";
    return "auth.password_strength_strong";
  }, [next, score]);

  const strengthColor = useMemo(() => {
    if (!next.length) return colors.gray300;
    if (score <= 2) return colors.error;
    if (score <= 4) return colors.warning;
    return colors.success;
  }, [next, score]);

  const passwordsMatch = next.length > 0 && confirm.length > 0 && next === confirm;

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
    <View style={[styles.reqPill, ok && styles.reqPillMet, isRTL && styles.rowReverse]}>
      <View style={[styles.reqIconWrap, ok && styles.reqIconWrapMet]}>
        <MaterialCommunityIcons
          name={ok ? "check-bold" : "circle-outline"}
          size={ok ? 18 : 20}
          color={ok ? colors.white : colors.gray400}
        />
      </View>
      <Text style={[styles.reqText, ok && styles.reqTextMet]}>{label}</Text>
    </View>
  );

  return (
    <View style={styles.flex}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <FadeInView>
          <RNAnimated.View style={{ transform: [{ translateX: shakeX }] }}>
            <View style={[styles.cardShell, { maxWidth: maxCard }]}>
              <View style={styles.heroBand} />
              <View style={styles.heroContent}>
                <View style={styles.heroIconRing}>
                  <MaterialCommunityIcons name="shield-lock" size={36} color={colors.primary} />
                </View>
                <Text style={[styles.heroTitle, isRTL && styles.rtl]}>{t("profile.change_password")}</Text>
                <Text style={[styles.heroSub, isRTL && styles.rtl]}>{t("profile.change_password_sub")}</Text>
              </View>

              <View style={styles.formBlock}>
                <SlideUpViewDelayed delayMs={40}>
                  <Input
                    label={t("profile.current_password")}
                    value={current}
                    onChangeText={setCurrent}
                    secureTextEntry
                    accessibilityLabel={t("profile.current_password")}
                    leftIcon={<MaterialCommunityIcons name="lock-outline" size={22} color={colors.gray500} />}
                  />
                </SlideUpViewDelayed>
                <SlideUpViewDelayed delayMs={90}>
                  <Input
                    label={t("profile.new_password")}
                    value={next}
                    onChangeText={setNext}
                    secureTextEntry
                    accessibilityLabel={t("profile.new_password")}
                    leftIcon={<MaterialCommunityIcons name="lock-plus-outline" size={22} color={colors.gray500} />}
                  />
                  {next.length > 0 ? (
                    <View style={styles.strengthBlock}>
                      <View style={[styles.strengthHeader, isRTL && styles.rowReverse]}>
                        <Text style={styles.strengthLabel}>{t("profile.password_strength_meter")}</Text>
                        {strengthLabelKey ? (
                          <View style={[styles.strengthBadge, { backgroundColor: strengthColor + "22" }]}>
                            <Text style={[styles.strengthBadgeText, { color: strengthColor }]}>{t(strengthLabelKey)}</Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.meterTrack}>
                        <View
                          style={[
                            styles.meterFill,
                            {
                              width: `${(score / 5) * 100}%`,
                              backgroundColor: strengthColor,
                            },
                          ]}
                        />
                      </View>
                      <View style={styles.segmentsRow}>
                        {[0, 1, 2, 3, 4].map((i) => (
                          <View
                            key={i}
                            style={[styles.segment, i < score ? { backgroundColor: strengthColor } : { backgroundColor: colors.gray200 }]}
                          />
                        ))}
                      </View>
                    </View>
                  ) : null}
                </SlideUpViewDelayed>
                <SlideUpViewDelayed delayMs={140}>
                  <Input
                    label={t("auth.confirm_password")}
                    value={confirm}
                    onChangeText={setConfirm}
                    secureTextEntry
                    accessibilityLabel={t("auth.confirm_password")}
                    leftIcon={<MaterialCommunityIcons name="lock-check-outline" size={22} color={colors.gray500} />}
                  />
                  {passwordsMatch ? (
                    <View style={[styles.matchChip, isRTL && styles.rowReverse]}>
                      <MaterialCommunityIcons name="check-circle" size={18} color={colors.success} />
                      <Text style={styles.matchChipText}>{t("profile.passwords_match_ok")}</Text>
                    </View>
                  ) : confirm.length > 0 && next !== confirm ? (
                    <View style={[styles.matchChip, styles.matchChipWarn, isRTL && styles.rowReverse]}>
                      <MaterialCommunityIcons name="alert-circle-outline" size={18} color={colors.warning} />
                      <Text style={styles.matchChipTextWarn}>{t("errors.password_match")}</Text>
                    </View>
                  ) : null}
                </SlideUpViewDelayed>

                <View style={styles.rulesCard}>
                  <View style={[styles.rulesCardHeader, isRTL && styles.rowReverse]}>
                    <MaterialCommunityIcons name="format-list-checks" size={20} color={colors.primary} />
                    <Text style={[styles.rulesCardTitle, isRTL && styles.rtl]}>{t("profile.password_rules_title")}</Text>
                  </View>
                  {reqRow(checks.len, t("profile.pw_rule_length"))}
                  {reqRow(checks.upper, t("profile.pw_rule_upper"))}
                  {reqRow(checks.lower, t("profile.pw_rule_lower"))}
                  {reqRow(checks.num, t("profile.pw_rule_number"))}
                  {reqRow(checks.special, t("profile.pw_rule_special"))}
                </View>

                {formError ? (
                  <View style={styles.errBox} accessibilityRole="alert">
                    <MaterialCommunityIcons name="alert-circle-outline" size={22} color={colors.error} />
                    <Text style={styles.errText}>{formError}</Text>
                  </View>
                ) : null}

                <Pressable
                  onPress={handleSave}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityLabel={t("common.save")}
                  style={({ pressed }) => [
                    styles.saveBtn,
                    pressed && !saving && styles.saveBtnPressed,
                    saving && styles.saveBtnDisabled,
                    Platform.OS === "web" && styles.cursorPointer,
                  ]}
                >
                  {saving ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <View style={[styles.saveBtnInner, isRTL && styles.rowReverse]}>
                      <MaterialCommunityIcons name="lock-reset" size={22} color={colors.white} />
                      <Text style={styles.saveBtnText}>{t("common.save")}</Text>
                    </View>
                  )}
                </Pressable>

                <Pressable
                  onPress={() => router.push("/(tabs)/")}
                  style={({ pressed }) => [styles.homeLink, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                >
                  <MaterialCommunityIcons name="home-variant-outline" size={20} color={colors.primary} />
                  <Text style={styles.homeLinkText}>{t("profile.change_password_back_home")}</Text>
                </Pressable>
              </View>
            </View>
          </RNAnimated.View>
        </FadeInView>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.gray100 },
  scroll: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    alignItems: "center",
  },
  cardShell: {
    width: "100%",
    backgroundColor: colors.white,
    borderRadius: radius["2xl"],
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.lg,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 16px 48px rgba(30, 58, 138, 0.12)" } as object) : {}),
  },
  heroBand: {
    height: 96,
    width: "100%",
    backgroundColor: colors.primaryDark,
  },
  heroContent: {
    alignItems: "center",
    marginTop: -44,
    paddingHorizontal: spacing[5],
    paddingBottom: spacing[2],
  },
  heroIconRing: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: colors.white,
    ...shadows.lg,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 8px 24px rgba(30, 58, 138, 0.2)" } as object) : {}),
  },
  heroTitle: {
    ...typography.xl,
    fontWeight: "900",
    color: colors.gray900,
    marginTop: spacing[4],
    textAlign: "center",
  },
  heroSub: {
    ...typography.sm,
    color: colors.gray600,
    marginTop: spacing[2],
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 320,
  },
  formBlock: {
    paddingHorizontal: spacing[5],
    paddingBottom: spacing[6],
    paddingTop: spacing[4],
    gap: 0,
  },
  strengthBlock: {
    marginTop: spacing[2],
    marginBottom: spacing[3],
  },
  strengthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing[2],
  },
  strengthLabel: {
    ...typography.xs,
    fontWeight: "800",
    color: colors.gray700,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  strengthBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  strengthBadgeText: {
    ...typography.xs,
    fontWeight: "800",
  },
  meterTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.gray200,
    overflow: "hidden",
  },
  meterFill: {
    height: "100%",
    borderRadius: 4,
  },
  segmentsRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: spacing[2],
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  rulesCard: {
    backgroundColor: colors.gray50,
    borderRadius: radius.xl,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: spacing[2],
    marginBottom: spacing[3],
  },
  rulesCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: spacing[3],
  },
  rulesCardTitle: {
    ...typography.sm,
    fontWeight: "800",
    color: colors.gray900,
    flex: 1,
  },
  reqPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  reqPillMet: {
    backgroundColor: colors.success + "12",
    borderColor: colors.success + "44",
  },
  reqIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.gray200,
    alignItems: "center",
    justifyContent: "center",
  },
  reqIconWrapMet: {
    backgroundColor: colors.success,
  },
  reqText: {
    ...typography.sm,
    color: colors.gray600,
    flex: 1,
    fontWeight: "500",
  },
  reqTextMet: {
    color: colors.gray900,
    fontWeight: "700",
  },
  matchChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: spacing[2],
    alignSelf: "flex-start",
    backgroundColor: colors.success + "18",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.lg,
  },
  matchChipWarn: {
    backgroundColor: colors.warning + "18",
  },
  matchChipText: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.success,
  },
  matchChipTextWarn: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.warning,
  },
  errBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: colors.errorLight + "22",
    padding: spacing[4],
    borderRadius: radius.lg,
    marginBottom: spacing[3],
    borderWidth: 1,
    borderColor: colors.error + "33",
  },
  errText: { flex: 1, color: colors.error, fontWeight: "600", ...typography.sm, lineHeight: 20 },
  saveBtn: {
    width: "100%",
    minHeight: 54,
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing[5],
    ...shadows.md,
  },
  saveBtnInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  saveBtnPressed: { opacity: 0.94 },
  saveBtnDisabled: { opacity: 0.75 },
  saveBtnText: {
    ...typography.base,
    fontWeight: "800",
    color: colors.white,
    fontSize: 17,
  },
  cursorPointer: Platform.OS === "web" ? ({ cursor: "pointer" } as object) : {},
  homeLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: spacing[5],
    paddingVertical: spacing[3],
  },
  homeLinkText: { fontSize: 15, fontWeight: "700", color: colors.primary },
  rtl: { writingDirection: "rtl", textAlign: "right" },
  rowReverse: { flexDirection: "row-reverse" },
});
