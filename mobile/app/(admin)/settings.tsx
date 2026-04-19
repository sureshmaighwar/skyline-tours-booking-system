/**
 * Admin Settings: sub-tabs General, Booking, Payment, Email, Security.
 * Loads/saves via GET/PUT admin settings API; toast feedback; form re-syncs after save.
 */
import React, { useState, useCallback, useEffect, useRef } from "react";

import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  I18nManager,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, Input, Toast } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors, spacing, radius, shadows, typography } from "@/components/ui/theme";
import { getAdminSettings, updateAdminSettings } from "@/services/admin.service";
import { adminStyles } from "@/styles/adminStyles";

type SettingsSubTab = "general" | "booking" | "payment" | "email" | "security";

const SUB_TABS: {
  key: SettingsSubTab;
  labelKey: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
}[] = [
  { key: "general", labelKey: "settings_admin.tab_general", icon: "office-building-outline" },
  { key: "booking", labelKey: "settings_admin.tab_booking", icon: "calendar-clock" },
  { key: "payment", labelKey: "settings_admin.tab_payment", icon: "credit-card-outline" },
  { key: "email", labelKey: "settings_admin.tab_email", icon: "email-outline" },
  { key: "security", labelKey: "settings_admin.tab_security", icon: "shield-lock-outline" },
];

function SectionHeader({
  icon,
  title,
  subtitle,
  isRTL,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  title: string;
  subtitle?: string;
  isRTL: boolean;
}) {
  return (
    <View style={[styles.sectionHeader, isRTL && styles.rowReverse]}>
      <View style={styles.sectionIconBubble}>
        <MaterialCommunityIcons name={icon} size={22} color={colors.primary} />
      </View>
      <View style={styles.sectionHeaderText}>
        <Text style={[styles.sectionTitle, isRTL && styles.rtlText]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.sectionHint, isRTL && styles.rtlText]}>{subtitle}</Text>
        ) : null}
      </View>
    </View>
  );
}

export default function AdminSettingsScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const maxW = Math.min(720, Math.max(320, winW - spacing[4] * 2));

  const [subTab, setSubTab] = useState<SettingsSubTab>("general");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ visible: boolean; message: string; variant: "success" | "error" }>({
    visible: false,
    message: "",
    variant: "success",
  });

  const [propertyName, setPropertyName] = useState("");
  const [address, setAddress] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [fullRefundDays, setFullRefundDays] = useState("");
  const [partial50Days, setPartial50Days] = useState("");
  const [partial25Days, setPartial25Days] = useState("");
  const [bookingConfirmationSubject, setBookingConfirmationSubject] = useState("");
  const [paymentReceiptSubject, setPaymentReceiptSubject] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [securityNotes, setSecurityNotes] = useState("");

  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);

  const { data: settings, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "settings"],
    queryFn: getAdminSettings,
  });

  const hasSyncedSettings = useRef(false);

  const applySettingsToForm = useCallback((s: NonNullable<typeof settings>) => {
    setPropertyName(s.property_name ?? "");
    setAddress(s.address ?? "");
    setContactInfo(s.contact_info ?? "");
    const cp = s.cancellation_policy ?? {};
    setFullRefundDays(String(cp.full_refund_days ?? 7));
    setPartial50Days(String(cp.partial_50_days ?? 3));
    setPartial25Days(String(cp.partial_25_days ?? 1));
    const et = s.email_templates ?? {};
    setBookingConfirmationSubject(et.booking_confirmation_subject ?? "");
    setPaymentReceiptSubject(et.payment_receipt_subject ?? "");
    setPaymentNotes(s.payment_notes ?? "");
    setSecurityNotes(s.security_notes ?? "");
  }, []);

  useEffect(() => {
    if (!settings) return;
    if (!hasSyncedSettings.current) {
      hasSyncedSettings.current = true;
      applySettingsToForm(settings);
    }
  }, [settings, applySettingsToForm]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    setToast((x) => ({ ...x, visible: false }));
    try {
      await updateAdminSettings({
        property_name: propertyName || undefined,
        address: address || undefined,
        contact_info: contactInfo || undefined,
        cancellation_policy: {
          full_refund_days: parseInt(fullRefundDays, 10) || 7,
          partial_50_days: parseInt(partial50Days, 10) || 3,
          partial_25_days: parseInt(partial25Days, 10) || 1,
        },
        email_templates: {
          booking_confirmation_subject: bookingConfirmationSubject || undefined,
          payment_receipt_subject: paymentReceiptSubject || undefined,
        },
        payment_notes: paymentNotes || undefined,
        security_notes: securityNotes || undefined,
      });
      hasSyncedSettings.current = false;
      await queryClient.invalidateQueries({ queryKey: ["admin", "settings"] });
      setToast({
        visible: true,
        message: t("settings_admin.save_success_detail"),
        variant: "success",
      });
    } catch {
      setToast({
        visible: true,
        message: t("settings_admin.save_error_detail"),
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }, [
    propertyName,
    address,
    contactInfo,
    fullRefundDays,
    partial50Days,
    partial25Days,
    bookingConfirmationSubject,
    paymentReceiptSubject,
    paymentNotes,
    securityNotes,
    queryClient,
    t,
  ]);

  if (isLoading && !settings) {
    return (
      <View style={adminStyles.screen}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>{t("common.loading")}</Text>
        </View>
      </View>
    );
  }

  if (isError && !settings) {
    return (
      <View style={adminStyles.screen}>
        <View style={styles.loadingWrap}>
          <MaterialCommunityIcons name="cloud-off-outline" size={48} color={colors.error} />
          <Text style={styles.errorTitle}>{t("settings_admin.save_error_detail")}</Text>
          <Pressable onPress={() => refetch()} style={styles.retryBtn} accessibilityRole="button">
            <Text style={styles.retryBtnText}>{t("common.retry")}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <ScrollView
        style={adminStyles.screen}
        contentContainerStyle={[styles.scrollInner, { paddingBottom: insets.bottom + 120 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.shell, { maxWidth: maxW }]}>
          <View style={styles.hero}>
            <View style={styles.heroIconRing}>
              <MaterialCommunityIcons name="cog-outline" size={30} color={colors.primary} />
            </View>
            <Text style={[styles.heroSubtitle, isRTL && styles.rtlText]}>{t("settings_admin.hero_subtitle")}</Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.tabsScroll, { flexDirection: rowDir }]}
          >
            {SUB_TABS.map((st) => {
              const active = subTab === st.key;
              return (
                <Pressable
                  key={st.key}
                  onPress={() => setSubTab(st.key)}
                  style={({ pressed }) => [
                    styles.tab,
                    active ? styles.tabActive : styles.tabInactive,
                    pressed && { opacity: 0.92 },
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <MaterialCommunityIcons
                    name={st.icon}
                    size={18}
                    color={active ? colors.white : colors.gray600}
                    style={isRTL ? { marginLeft: 8 } : { marginRight: 8 }}
                  />
                  <Text style={[styles.tabText, active ? styles.tabTextActive : styles.tabTextInactive]} numberOfLines={1}>
                    {t(st.labelKey)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {subTab === "general" && (
            <>
              <SectionHeader
                icon="office-building-outline"
                title={t("settings_admin.section_general")}
                isRTL={isRTL}
              />
              <FadeInViewDelayed>
                <View style={styles.card}>
                  <Input
                    label={t("settings_admin.property_name")}
                    value={propertyName}
                    onChangeText={setPropertyName}
                    placeholder={t("settings_admin.property_name_placeholder")}
                  />
                  <Input
                    label={t("settings_admin.address")}
                    value={address}
                    onChangeText={setAddress}
                    placeholder={t("settings_admin.address_placeholder")}
                  />
                  <Input
                    label={t("settings_admin.contact_info")}
                    value={contactInfo}
                    onChangeText={setContactInfo}
                    placeholder={t("settings_admin.contact_placeholder")}
                  />
                </View>
              </FadeInViewDelayed>
            </>
          )}

          {subTab === "booking" && (
            <>
              <SectionHeader
                icon="calendar-remove"
                title={t("settings_admin.section_booking")}
                subtitle={t("settings_admin.section_booking_hint")}
                isRTL={isRTL}
              />
              <FadeInViewDelayed>
                <View style={styles.card}>
                  <Input
                    label={t("settings_admin.full_refund_days")}
                    value={fullRefundDays}
                    onChangeText={setFullRefundDays}
                    placeholder="7"
                    keyboardType="numeric"
                  />
                  <Input
                    label={t("settings_admin.partial_50_days")}
                    value={partial50Days}
                    onChangeText={setPartial50Days}
                    placeholder="3"
                    keyboardType="numeric"
                  />
                  <Input
                    label={t("settings_admin.partial_25_days")}
                    value={partial25Days}
                    onChangeText={setPartial25Days}
                    placeholder="1"
                    keyboardType="numeric"
                  />
                </View>
              </FadeInViewDelayed>
            </>
          )}

          {subTab === "payment" && (
            <>
              <SectionHeader
                icon="cash-multiple"
                title={t("settings_admin.section_payment")}
                subtitle={t("settings_admin.section_payment_hint")}
                isRTL={isRTL}
              />
              <FadeInViewDelayed>
                <View style={styles.card}>
                  <Input
                    label={t("settings_admin.payment_notes_label")}
                    value={paymentNotes}
                    onChangeText={setPaymentNotes}
                    placeholder={t("settings_admin.payment_notes_placeholder")}
                    multiline
                  />
                </View>
              </FadeInViewDelayed>
            </>
          )}

          {subTab === "email" && (
            <>
              <SectionHeader
                icon="email-edit-outline"
                title={t("settings_admin.section_email")}
                subtitle={t("settings_admin.section_email_hint")}
                isRTL={isRTL}
              />
              <FadeInViewDelayed>
                <View style={styles.card}>
                  <Input
                    label={t("settings_admin.booking_email_subject")}
                    value={bookingConfirmationSubject}
                    onChangeText={setBookingConfirmationSubject}
                    placeholder={t("settings_admin.booking_email_placeholder")}
                  />
                  <Input
                    label={t("settings_admin.receipt_email_subject")}
                    value={paymentReceiptSubject}
                    onChangeText={setPaymentReceiptSubject}
                    placeholder={t("settings_admin.receipt_email_placeholder")}
                  />
                </View>
              </FadeInViewDelayed>
            </>
          )}

          {subTab === "security" && (
            <>
              <SectionHeader
                icon="shield-account-outline"
                title={t("settings_admin.section_security")}
                subtitle={t("settings_admin.section_security_hint")}
                isRTL={isRTL}
              />
              <FadeInViewDelayed>
                <View style={styles.card}>
                  <Input
                    label={t("settings_admin.security_notes_label")}
                    value={securityNotes}
                    onChangeText={setSecurityNotes}
                    placeholder={t("settings_admin.security_notes_placeholder")}
                    multiline
                  />
                </View>
              </FadeInViewDelayed>
            </>
          )}
        </View>
      </ScrollView>

      <View style={[styles.stickyBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={[styles.stickyInner, { maxWidth: maxW }]}>
          <Button
            title={t("common.save")}
            onPress={handleSave}
            isLoading={saving}
            disabled={!settings}
            size="lg"
            style={styles.saveBtn}
          />
        </View>
      </View>

      <Toast
        visible={toast.visible}
        message={toast.message}
        variant={toast.variant === "success" ? "success" : "error"}
        position="top"
        onDismiss={() => setToast((x) => ({ ...x, visible: false }))}
        autoDismissMs={3500}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.gray100 },
  scrollInner: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    alignItems: "center",
  },
  shell: {
    width: "100%",
    paddingBottom: spacing[4],
  },
  loadingWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: spacing[4],
    padding: spacing[6],
  },
  loadingText: { ...typography.base, color: colors.gray500 },
  errorTitle: {
    ...typography.base,
    color: colors.gray700,
    textAlign: "center",
    maxWidth: 300,
    lineHeight: 24,
  },
  retryBtn: {
    marginTop: spacing[3],
    paddingHorizontal: spacing[6],
    paddingVertical: 12,
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
  },
  retryBtnText: { color: colors.white, fontWeight: "800", fontSize: 16 },
  hero: {
    alignItems: "center",
    marginBottom: spacing[5],
  },
  heroIconRing: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing[3],
    ...shadows.sm,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 8px 24px rgba(30, 58, 138, 0.1)" } as object) : {}),
  },
  heroSubtitle: {
    ...typography.sm,
    color: colors.gray600,
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 400,
  },
  rtlText: { writingDirection: "rtl", textAlign: "right" },
  tabsScroll: {
    gap: 10,
    paddingVertical: 4,
    marginBottom: spacing[5],
    paddingRight: spacing[2],
  },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing[4],
    paddingVertical: 12,
    borderRadius: radius.full,
    minHeight: 46,
  },
  tabActive: {
    backgroundColor: colors.primary,
    ...shadows.sm,
  },
  tabInactive: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabText: { ...typography.sm, fontWeight: "800", maxWidth: 140 },
  tabTextActive: { color: colors.white },
  tabTextInactive: { color: colors.gray700 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: spacing[3],
  },
  rowReverse: { flexDirection: "row-reverse" },
  sectionIconBubble: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primaryLight + "22",
    alignItems: "center",
    justifyContent: "center",
  },
  sectionHeaderText: { flex: 1 },
  sectionTitle: {
    ...typography.lg,
    fontWeight: "800",
    color: colors.gray900,
  },
  sectionHint: {
    ...typography.sm,
    color: colors.gray600,
    marginTop: 4,
    lineHeight: 20,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing[5],
    marginBottom: spacing[4],
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.md,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 8px 28px rgba(0,0,0,0.06)" } as object) : {}),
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
  },
  saveBtn: {
    width: "100%",
    minHeight: 52,
  },
});
