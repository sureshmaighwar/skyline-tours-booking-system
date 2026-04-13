/**
 * Settings: grouped cards (notifications, language/region, privacy, security), sticky save/reset. Persists to AsyncStorage.
 */
import React, { useState, useEffect, useCallback } from "react";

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
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Picker } from "@react-native-picker/picker";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Toast } from "@/components/ui";
import { FadeInView, SlideUpViewDelayed, AnimatedButton } from "@/components/ui/Animated";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { colors, spacing, radius, shadows } from "@/components/ui/theme";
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
  currency: "EGP",
  timezone: "Africa/Cairo",
};

const CURRENCIES = ["EGP", "USD", "EUR", "GBP", "SAR", "AED"] as const;
const TIMEZONES = ["Africa/Cairo", "UTC", "Asia/Dubai", "Europe/London", "America/New_York"] as const;

const SectionCard = ({
  title,
  children,
  delay,
}: {
  title: string;
  children: React.ReactNode;
  delay: number;
}) => (
  <SlideUpViewDelayed delayMs={delay}>
    <Text style={styles.sectionTitle}>{title}</Text>
    <View style={styles.card}>{children}</View>
  </SlideUpViewDelayed>
);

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
        contentContainerStyle={{ padding: spacing[4], paddingBottom: insets.bottom + 120 }}
        showsVerticalScrollIndicator={false}
      >
        <FadeInView>
          <Text style={[styles.pageTitle, isRTL && styles.textRTL]}>{t("profile.settings")}</Text>
        </FadeInView>

        <SectionCard title={t("profile.email_notifications")} delay={(d += 50)}>
          <Row label={t("notifications.booking_confirm")} value={bookingConfirm} onValueChange={setBookingConfirm} isRTL={isRTL} />
          <Row label={t("notifications.booking_reminder")} value={bookingReminder} onValueChange={setBookingReminder} isRTL={isRTL} />
          <Row label={t("notifications.special_offers")} value={specialOffers} onValueChange={setSpecialOffers} isRTL={isRTL} />
          <Row label={t("notifications.newsletter")} value={newsletter} onValueChange={setNewsletter} isRTL={isRTL} last />
        </SectionCard>

        <SectionCard title={t("profile.sms_notifications")} delay={(d += 50)}>
          <Row label={t("notifications.booking_alerts")} value={bookingAlerts} onValueChange={setBookingAlerts} isRTL={isRTL} />
          <Row label={t("notifications.checkin_reminder")} value={checkinReminder} onValueChange={setCheckinReminder} isRTL={isRTL} last />
        </SectionCard>

        <SectionCard title={t("profile.push_notifications")} delay={(d += 50)}>
          <Row
            label={t("profile.push_notifications")}
            value={adv.pushNotif}
            onValueChange={(v) => setAdv((a) => ({ ...a, pushNotif: v }))}
            isRTL={isRTL}
            last
          />
        </SectionCard>

        <SectionCard title={t("profile.language_region")} delay={(d += 50)}>
          <View style={[styles.langBlock, isRTL && styles.textRTL]}>
            <View style={[styles.langRow, isRTL && styles.rowReverse]}>
              <MaterialCommunityIcons name="translate" size={22} color={colors.primary} />
              <Text style={styles.langLabel}>{t("profile.language")}</Text>
            </View>
            <View style={styles.pickerShell}>
              <LanguageSwitcher />
            </View>
            <Text style={styles.flagHint}>{t("profile.language_flags_hint")}</Text>
          </View>
          <Text style={[styles.pickerLabel, isRTL && styles.textRTL]}>{t("nav.currency")}</Text>
          <View style={styles.pickerWrap}>
            <Picker
              selectedValue={adv.currency}
              onValueChange={(v) => setAdv((a) => ({ ...a, currency: String(v) }))}
              accessibilityLabel={t("nav.currency")}
              dropdownIconColor={colors.gray600}
            >
              {CURRENCIES.map((c) => (
                <Picker.Item key={c} label={c} value={c} color={colors.gray900} />
              ))}
            </Picker>
          </View>
          <Text style={[styles.pickerLabel, isRTL && styles.textRTL]}>{t("profile.timezone")}</Text>
          <View style={styles.pickerWrap}>
            <Picker
              selectedValue={adv.timezone}
              onValueChange={(v) => setAdv((a) => ({ ...a, timezone: String(v) }))}
              accessibilityLabel={t("profile.timezone")}
              dropdownIconColor={colors.gray600}
            >
              {TIMEZONES.map((tz) => (
                <Picker.Item key={tz} label={tz} value={tz} color={colors.gray900} />
              ))}
            </Picker>
          </View>
        </SectionCard>

        <SectionCard title={t("profile.privacy_section")} delay={(d += 50)}>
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

        <SectionCard title={t("profile.security")} delay={(d += 50)}>
          <Row
            label={t("profile.two_factor")}
            value={adv.twoFactor}
            onValueChange={(v) => setAdv((a) => ({ ...a, twoFactor: v }))}
            isRTL={isRTL}
          />
          <Text style={[styles.pickerLabel, isRTL && styles.textRTL]}>{t("profile.session_timeout")}</Text>
          <View style={styles.pickerWrap}>
            <Picker
              selectedValue={adv.sessionTimeout}
              onValueChange={(v) => setAdv((a) => ({ ...a, sessionTimeout: String(v) }))}
              accessibilityLabel={t("profile.session_timeout")}
            >
              <Picker.Item label={t("profile.session_15")} value="15" color={colors.gray900} />
              <Picker.Item label={t("profile.session_30")} value="30" color={colors.gray900} />
              <Picker.Item label={t("profile.session_60")} value="60" color={colors.gray900} />
              <Picker.Item label={t("profile.session_never")} value="0" color={colors.gray900} />
            </Picker>
          </View>
          <Row
            label={t("profile.login_alerts")}
            value={adv.loginAlerts}
            onValueChange={(v) => setAdv((a) => ({ ...a, loginAlerts: v }))}
            isRTL={isRTL}
            last
          />
          <Pressable
            style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.85 }]}
            onPress={() => router.push("/(account)/change-password")}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="lock-outline" size={22} color={colors.primary} />
            <Text style={styles.linkText}>{t("profile.change_password")}</Text>
            <MaterialCommunityIcons name="chevron-right" size={22} color={colors.gray400} />
          </Pressable>
        </SectionCard>

        <SlideUpViewDelayed delayMs={(d += 50)}>
          <Pressable onPress={handleLogout} style={styles.logoutLink}>
            <Text style={styles.logoutLinkText}>{t("auth.logout")}</Text>
          </Pressable>
        </SlideUpViewDelayed>
      </ScrollView>

      <View style={[styles.stickyBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <AnimatedButton onPress={handleSave} style={styles.stickyPrimaryWrap}>
          <View style={[styles.stickyPrimary, saving && { opacity: 0.8 }]}>
            {saving ? <ActivityIndicator color={colors.white} /> : <Text style={styles.stickyPrimaryText}>{t("common.save")}</Text>}
          </View>
        </AnimatedButton>
        <Pressable onPress={handleReset} style={styles.stickyDanger} accessibilityRole="button">
          <Text style={styles.stickyDangerText}>{t("profile.reset_settings")}</Text>
        </Pressable>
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
  flex: { flex: 1, backgroundColor: colors.gray50 },
  scroll: { flex: 1 },
  pageTitle: { fontSize: 22, fontWeight: "800", color: colors.gray900, marginBottom: spacing[4] },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.gray500,
    letterSpacing: 0.5,
    marginBottom: 8,
    marginTop: 8,
    textTransform: "uppercase",
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    ...shadows.md,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 4px 20px rgba(0,0,0,0.06)" } as object) : {}),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: spacing[4],
    minHeight: 52,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowReverse: { flexDirection: "row-reverse" },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.gray900, paddingRight: 12 },
  textRTL: { writingDirection: "rtl", textAlign: "right" },
  langBlock: { padding: spacing[4] },
  langRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  langLabel: { fontSize: 16, fontWeight: "700", color: colors.gray900 },
  pickerShell: { alignItems: "stretch" },
  flagHint: { fontSize: 12, color: colors.gray500, marginTop: 8 },
  pickerLabel: { fontSize: 13, fontWeight: "600", color: colors.gray700, paddingHorizontal: spacing[4], paddingTop: 12, paddingBottom: 4 },
  pickerWrap: { marginHorizontal: spacing[3], marginBottom: spacing[3], borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: "hidden" },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: spacing[4],
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  linkText: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.primary },
  logoutLink: { alignItems: "center", paddingVertical: 16 },
  logoutLinkText: { color: colors.error, fontWeight: "700", fontSize: 15 },
  stickyBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing[4],
    paddingTop: 12,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...shadows.md,
    gap: 10,
  },
  stickyPrimaryWrap: { width: "100%" },
  stickyPrimary: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    minHeight: 48,
  },
  stickyPrimaryText: { color: colors.white, fontWeight: "800", fontSize: 16 },
  stickyDanger: {
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.error,
    minHeight: 44,
    justifyContent: "center",
  },
  stickyDangerText: { color: colors.error, fontWeight: "800", fontSize: 15 },
});
