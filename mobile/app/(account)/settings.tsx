/**
 * Settings: grouped cards (notifications, language/region, privacy, security), sticky save/reset. Persists to AsyncStorage.
 */
import React, { useState, useEffect, useCallback, useMemo } from "react";

import {
  View,
  Text,
  ScrollView,
  Switch,
  I18nManager,
  StyleSheet,
  Platform,
  Pressable,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Toast, SettingsSelect, type SettingsSelectOption } from "@/components/ui";
import { FadeInView, SlideUpViewDelayed } from "@/components/ui/Animated";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { colors, spacing, radius, shadows, typography } from "@/components/ui/theme";
import { clearTokens } from "@/services/auth.service";
import { useAuthStore } from "@/store/authStore";
import { clearRoomsFilters } from "@/store/roomsStore";

const SETTINGS_NOTIF_KEY = "settings_notification_prefs";
const SETTINGS_ADVANCED_KEY = "stayline_settings_advanced_v1";

type AdvancedSettings = {
  pushNotif: boolean;
  profileVisible: boolean;
  bookingHistoryVisible: boolean;
  dataSharing: boolean;
  twoFactor: boolean;
  sessionTimeout: string;
  loginAlerts: boolean;
  currency: string;
  timezone: string;
};

const DEFAULT_ADVANCED: AdvancedSettings = {
  pushNotif: true,
  profileVisible: true,
  bookingHistoryVisible: true,
  dataSharing: false,
  twoFactor: false,
  sessionTimeout: "30",
  loginAlerts: true,
  currency: "USD",
  timezone: "Africa/Cairo",
};

const CURRENCIES = ["USD", "EGP", "EUR", "GBP", "SAR", "AED"] as const;
const TIMEZONES = ["Africa/Cairo", "UTC", "Asia/Dubai", "Europe/London", "America/New_York"] as const;

type SectionIconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

function SectionCard({
  title,
  icon,
  children,
  delay,
}: {
  title: string;
  icon: SectionIconName;
  children: React.ReactNode;
  delay: number;
}) {
  return (
    <SlideUpViewDelayed delayMs={delay}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionIconBubble}>
          <MaterialCommunityIcons name={icon} size={22} color={colors.primary} />
        </View>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      <View style={styles.card}>{children}</View>
    </SlideUpViewDelayed>
  );
}

const Row = ({
  label,
  value,
  onValueChange,
  isRTL,
  last,
}: {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  isRTL: boolean;
  last?: boolean;
}) => (
  <View style={[styles.row, !last && styles.rowBorder, isRTL && styles.rowReverse]}>
    <Text style={[styles.rowLabel, isRTL && styles.textRTL]}>{label}</Text>
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: colors.gray300, true: colors.primaryLight }}
      thumbColor={colors.white}
      accessibilityLabel={label}
    />
  </View>
);

export default function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const maxContent = Math.min(560, Math.max(320, winW - spacing[4] * 2));
  const logout = useAuthStore((s) => s.logout);

  const [bookingConfirm, setBookingConfirm] = useState(true);
  const [bookingReminder, setBookingReminder] = useState(true);
  const [specialOffers, setSpecialOffers] = useState(false);
  const [newsletter, setNewsletter] = useState(false);
  const [bookingAlerts, setBookingAlerts] = useState(true);
  const [checkinReminder, setCheckinReminder] = useState(true);

  const [adv, setAdv] = useState<AdvancedSettings>(DEFAULT_ADVANCED);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ visible: boolean; message: string; variant: "success" | "info" }>({
    visible: false,
    message: "",
    variant: "success",
  });

  const isRTL = I18nManager.isRTL;

  const currencyOptions: SettingsSelectOption[] = useMemo(
    () => CURRENCIES.map((c) => ({ label: c, value: c })),
    []
  );

  const timezoneOptions: SettingsSelectOption[] = useMemo(
    () => TIMEZONES.map((tz) => ({ label: tz.replace(/_/g, " "), value: tz })),
    []
  );

  const sessionOptions: SettingsSelectOption[] = useMemo(
    () => [
      { value: "15", label: t("profile.session_15") },
      { value: "30", label: t("profile.session_30") },
      { value: "60", label: t("profile.session_60") },
      { value: "0", label: t("profile.session_never") },
    ],
    [t]
  );

  useEffect(() => {
    let c = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(SETTINGS_NOTIF_KEY);
        if (c || !raw) return;
        const prefs = JSON.parse(raw);
        if (prefs.bookingConfirm !== undefined) setBookingConfirm(!!prefs.bookingConfirm);
        if (prefs.bookingReminder !== undefined) setBookingReminder(!!prefs.bookingReminder);
        if (prefs.specialOffers !== undefined) setSpecialOffers(!!prefs.specialOffers);
        if (prefs.newsletter !== undefined) setNewsletter(!!prefs.newsletter);
        if (prefs.bookingAlerts !== undefined) setBookingAlerts(!!prefs.bookingAlerts);
        if (prefs.checkinReminder !== undefined) setCheckinReminder(!!prefs.checkinReminder);
      } catch {
        /* ignore: invalid stored settings */
      }
    })();
    return () => {
      c = true;
    };
  }, []);

  useEffect(() => {
    let c = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(SETTINGS_ADVANCED_KEY);
        if (c || !raw) return;
        const parsed = JSON.parse(raw) as Partial<AdvancedSettings>;
        if (parsed.currency === "EGP") {
          parsed.currency = "USD";
        }
        setAdv((prev) => ({ ...prev, ...parsed }));
      } catch {
        /* ignore: invalid stored advanced settings */
      }
    })();
    return () => {
      c = true;
    };
  }, []);

  const persistAll = useCallback(async () => {
    await AsyncStorage.setItem(
      SETTINGS_NOTIF_KEY,
      JSON.stringify({
        bookingConfirm,
        bookingReminder,
        specialOffers,
        newsletter,
        bookingAlerts,
        checkinReminder,
      })
    );
    await AsyncStorage.setItem(SETTINGS_ADVANCED_KEY, JSON.stringify(adv));
  }, [
    bookingConfirm,
    bookingReminder,
    specialOffers,
    newsletter,
    bookingAlerts,
    checkinReminder,
    adv,
  ]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistAll();
      setToast({ visible: true, message: t("profile.settings_saved"), variant: "success" });
    } catch {
      setToast({ visible: true, message: t("errors.server_error"), variant: "info" });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setBookingConfirm(true);
    setBookingReminder(true);
    setSpecialOffers(false);
    setNewsletter(false);
    setBookingAlerts(true);
    setCheckinReminder(true);
    setAdv(DEFAULT_ADVANCED);
    try {
      await AsyncStorage.removeItem(SETTINGS_NOTIF_KEY);
      await AsyncStorage.removeItem(SETTINGS_ADVANCED_KEY);
    } catch {
      /* ignore: storage clear failed */
    }
    setToast({ visible: true, message: t("profile.settings_reset"), variant: "info" });
  };

  const handleLogout = async () => {
    await clearTokens();
    clearRoomsFilters();
    logout();
    router.replace("/(auth)/login");
  };

  let d = 40;

  return (
    <View style={styles.flex}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 200 }]}
        showsVerticalScrollIndicator={false}
      >
        <FadeInView>
          <View style={[styles.shell, { maxWidth: maxContent }]}>
            <View style={styles.hero}>
              <View style={styles.heroIconRing}>
                <MaterialCommunityIcons name="cog-outline" size={32} color={colors.primary} />
              </View>
              <Text style={[styles.heroSubtitle, isRTL && styles.textRTL]}>{t("profile.settings_sub")}</Text>
            </View>

            <SectionCard title={t("profile.email_notifications")} icon="email-outline" delay={(d += 50)}>
              <Row label={t("notifications.booking_confirm")} value={bookingConfirm} onValueChange={setBookingConfirm} isRTL={isRTL} />
              <Row label={t("notifications.booking_reminder")} value={bookingReminder} onValueChange={setBookingReminder} isRTL={isRTL} />
              <Row label={t("notifications.special_offers")} value={specialOffers} onValueChange={setSpecialOffers} isRTL={isRTL} />
              <Row label={t("notifications.newsletter")} value={newsletter} onValueChange={setNewsletter} isRTL={isRTL} last />
            </SectionCard>

            <SectionCard title={t("profile.sms_notifications")} icon="message-text-outline" delay={(d += 50)}>
              <Row label={t("notifications.booking_alerts")} value={bookingAlerts} onValueChange={setBookingAlerts} isRTL={isRTL} />
              <Row label={t("notifications.checkin_reminder")} value={checkinReminder} onValueChange={setCheckinReminder} isRTL={isRTL} last />
            </SectionCard>

            <SectionCard title={t("profile.push_notifications")} icon="bell-ring-outline" delay={(d += 50)}>
              <Row
                label={t("profile.push_notifications")}
                value={adv.pushNotif}
                onValueChange={(v) => setAdv((a) => ({ ...a, pushNotif: v }))}
                isRTL={isRTL}
                last
              />
            </SectionCard>

            <SectionCard title={t("profile.language_region")} icon="earth" delay={(d += 50)}>
              <View style={[styles.fieldBlock, isRTL && styles.textRTL]}>
                <View style={[styles.fieldLabelRow, isRTL && styles.rowReverse]}>
                  <MaterialCommunityIcons name="translate" size={20} color={colors.gray600} />
                  <Text style={styles.fieldLabel}>{t("profile.language")}</Text>
                </View>
                <LanguageSwitcher fullWidth />
                <Text style={styles.flagHint}>{t("profile.language_flags_hint")}</Text>
              </View>

              <Text style={[styles.pickerLabel, isRTL && styles.textRTL]}>{t("nav.currency")}</Text>
              <SettingsSelect
                title={t("nav.currency")}
                value={adv.currency}
                options={currencyOptions}
                onValueChange={(v) => setAdv((a) => ({ ...a, currency: v }))}
                accessibilityLabel={t("nav.currency")}
              />

              <Text style={[styles.pickerLabel, isRTL && styles.textRTL]}>{t("profile.timezone")}</Text>
              <SettingsSelect
                title={t("profile.timezone")}
                value={adv.timezone}
                options={timezoneOptions}
                onValueChange={(v) => setAdv((a) => ({ ...a, timezone: v }))}
                accessibilityLabel={t("profile.timezone")}
              />
            </SectionCard>

            <SectionCard title={t("profile.policies_section_title")} icon="file-document-outline" delay={(d += 50)}>
              <Text style={[styles.pickerLabel, isRTL && styles.textRTL, { marginBottom: spacing[3] }]}>
                {t("profile.policies_section_body")}
              </Text>
              <Pressable
                style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.88 }]}
                onPress={() => router.push("/(tabs)/policies")}
                accessibilityRole="button"
              >
                <View style={styles.linkIconBubble}>
                  <MaterialCommunityIcons name="gavel" size={22} color={colors.primary} />
                </View>
                <Text style={styles.linkText}>{t("profile.policies_open_hub")}</Text>
                <MaterialCommunityIcons name="chevron-right" size={22} color={colors.gray400} />
              </Pressable>
            </SectionCard>

            <SectionCard title={t("profile.privacy_section")} icon="eye-outline" delay={(d += 50)}>
              <Row
                label={t("profile.profile_visibility")}
                value={adv.profileVisible}
                onValueChange={(v) => setAdv((a) => ({ ...a, profileVisible: v }))}
                isRTL={isRTL}
              />
              <Row
                label={t("profile.booking_history_visible")}
                value={adv.bookingHistoryVisible}
                onValueChange={(v) => setAdv((a) => ({ ...a, bookingHistoryVisible: v }))}
                isRTL={isRTL}
              />
              <Row
                label={t("profile.data_sharing")}
                value={adv.dataSharing}
                onValueChange={(v) => setAdv((a) => ({ ...a, dataSharing: v }))}
                isRTL={isRTL}
                last
              />
            </SectionCard>

            <SectionCard title={t("profile.security")} icon="shield-lock-outline" delay={(d += 50)}>
              <Row
                label={t("profile.two_factor")}
                value={adv.twoFactor}
                onValueChange={(v) => setAdv((a) => ({ ...a, twoFactor: v }))}
                isRTL={isRTL}
              />
              <Text style={[styles.pickerLabel, isRTL && styles.textRTL]}>{t("profile.session_timeout")}</Text>
              <SettingsSelect
                title={t("profile.session_timeout")}
                value={adv.sessionTimeout}
                options={sessionOptions}
                onValueChange={(v) => setAdv((a) => ({ ...a, sessionTimeout: v }))}
                accessibilityLabel={t("profile.session_timeout")}
              />
              <Row
                label={t("profile.login_alerts")}
                value={adv.loginAlerts}
                onValueChange={(v) => setAdv((a) => ({ ...a, loginAlerts: v }))}
                isRTL={isRTL}
                last
              />
              <Pressable
                style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.88 }]}
                onPress={() => router.push("/(account)/change-password")}
                accessibilityRole="button"
              >
                <View style={styles.linkIconBubble}>
                  <MaterialCommunityIcons name="lock-outline" size={22} color={colors.primary} />
                </View>
                <Text style={styles.linkText}>{t("profile.change_password")}</Text>
                <MaterialCommunityIcons name="chevron-right" size={22} color={colors.gray400} />
              </Pressable>
            </SectionCard>

            <SlideUpViewDelayed delayMs={(d += 50)}>
              <Pressable
                onPress={handleLogout}
                style={({ pressed }) => [styles.logoutBtn, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <MaterialCommunityIcons name="logout" size={22} color={colors.error} />
                <Text style={styles.logoutBtnText}>{t("auth.logout")}</Text>
              </Pressable>
            </SlideUpViewDelayed>
          </View>
        </FadeInView>
      </ScrollView>

      <View style={[styles.stickyBar, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <View style={[styles.stickyInner, { maxWidth: maxContent }]}>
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
                <MaterialCommunityIcons name="content-save-outline" size={22} color={colors.white} />
                <Text style={styles.saveBtnText}>{t("common.save")}</Text>
              </View>
            )}
          </Pressable>
          <Pressable
            onPress={handleReset}
            style={({ pressed }) => [styles.resetBtn, pressed && styles.resetBtnPressed, Platform.OS === "web" && styles.cursorPointer]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="restore" size={20} color={colors.error} />
            <Text style={styles.resetBtnText}>{t("profile.reset_settings")}</Text>
          </Pressable>
        </View>
      </View>

      <Toast
        visible={toast.visible}
        message={toast.message}
        variant={toast.variant}
        position="top"
        onDismiss={() => setToast((x) => ({ ...x, visible: false }))}
        autoDismissMs={3000}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.gray100 },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    alignItems: "center",
  },
  shell: {
    width: "100%",
    paddingBottom: spacing[4],
  },
  hero: {
    alignItems: "center",
    marginBottom: spacing[5],
  },
  heroIconRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.md,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 8px 24px rgba(30, 58, 138, 0.1)" } as object) : {}),
  },
  heroSubtitle: {
    ...typography.sm,
    color: colors.gray600,
    textAlign: "center",
    marginTop: spacing[4],
    lineHeight: 22,
    maxWidth: 340,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 10,
    marginTop: spacing[2],
  },
  sectionIconBubble: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primaryLight + "22",
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    ...typography.sm,
    fontWeight: "800",
    color: colors.gray800,
    letterSpacing: 0.4,
    flex: 1,
    textTransform: "uppercase",
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    ...shadows.md,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 8px 28px rgba(0,0,0,0.06)" } as object) : {}),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: spacing[4],
    minHeight: 54,
    gap: 16,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowReverse: { flexDirection: "row-reverse" },
  rowLabel: {
    flex: 1,
    ...typography.base,
    fontWeight: "600",
    color: colors.gray900,
  },
  textRTL: { writingDirection: "rtl", textAlign: "right" },
  fieldBlock: {
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  fieldLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: spacing[3],
  },
  fieldLabel: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.gray800,
  },
  flagHint: {
    ...typography.xs,
    color: colors.gray500,
    marginTop: spacing[3],
    lineHeight: 18,
  },
  pickerLabel: {
    ...typography.xs,
    fontWeight: "800",
    color: colors.gray600,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[2],
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: spacing[4],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    minHeight: 56,
  },
  linkIconBubble: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primaryLight + "18",
    alignItems: "center",
    justifyContent: "center",
  },
  linkText: { flex: 1, ...typography.base, fontWeight: "700", color: colors.primary },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: spacing[4],
    paddingVertical: 14,
    paddingHorizontal: spacing[5],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.error + "55",
    backgroundColor: colors.white,
  },
  logoutBtnText: {
    ...typography.base,
    fontWeight: "800",
    color: colors.error,
  },
  stickyBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 -6px 24px rgba(0,0,0,0.08)" } as object) : {}),
    ...shadows.sm,
  },
  stickyInner: {
    width: "100%",
    alignSelf: "center",
    gap: 12,
  },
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
  saveBtnPressed: { opacity: 0.94 },
  saveBtnDisabled: { opacity: 0.78 },
  saveBtnInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  saveBtnText: {
    ...typography.base,
    fontWeight: "800",
    color: colors.white,
    fontSize: 17,
  },
  resetBtn: {
    width: "100%",
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.error + "99",
    backgroundColor: colors.white,
  },
  resetBtnPressed: {
    backgroundColor: colors.error + "0C",
  },
  resetBtnText: {
    ...typography.base,
    fontWeight: "800",
    color: colors.error,
  },
  cursorPointer: Platform.OS === "web" ? ({ cursor: "pointer" } as object) : {},
});
