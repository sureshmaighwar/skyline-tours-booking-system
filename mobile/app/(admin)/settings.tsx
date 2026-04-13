/**
 * Admin Settings: sub-tabs General, Booking, Payment, Email, Security.
 */
import React, { useState, useCallback, useEffect, useRef } from "react";

import { View, Text, ScrollView, Pressable, ActivityIndicator, I18nManager } from "react-native";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Button, Input } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors } from "@/components/ui/theme";
import { getAdminSettings, updateAdminSettings } from "@/services/admin.service";
import { adminStyles } from "@/styles/adminStyles";

type SettingsSubTab = "general" | "booking" | "payment" | "email" | "security";

const SUB_TABS: { key: SettingsSubTab; label: string }[] = [
  { key: "general", label: "General" },
  { key: "booking", label: "Booking" },
  { key: "payment", label: "Payment" },
  { key: "email", label: "Email" },
  { key: "security", label: "Security" },
];

export default function AdminSettingsScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<SettingsSubTab>("general");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<"success" | "error" | null>(null);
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
  const rowDir = isRTL ? "row-reverse" as const : "row";

  const { data: settings, isLoading } = useQuery({
    queryKey: ["admin", "settings"],
    queryFn: getAdminSettings,
  });

  const hasSyncedSettings = useRef(false);
  useEffect(() => {
    if (settings && !hasSyncedSettings.current) {
      hasSyncedSettings.current = true;
      setPropertyName(settings.property_name ?? "");
      setAddress(settings.address ?? "");
      setContactInfo(settings.contact_info ?? "");
      const cp = settings.cancellation_policy ?? {};
      setFullRefundDays(String(cp.full_refund_days ?? 7));
      setPartial50Days(String(cp.partial_50_days ?? 3));
      setPartial25Days(String(cp.partial_25_days ?? 1));
      const et = settings.email_templates ?? {};
      setBookingConfirmationSubject(et.booking_confirmation_subject ?? "");
      setPaymentReceiptSubject(et.payment_receipt_subject ?? "");
      setPaymentNotes(settings.payment_notes ?? "");
      setSecurityNotes(settings.security_notes ?? "");
    }
  }, [settings]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    setMessage(null);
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
      await queryClient.invalidateQueries({ queryKey: ["admin", "settings"] });
      setMessage("success");
      setTimeout(() => setMessage(null), 3000);
    } catch (err: any) {
      setMessage("error");
      setTimeout(() => setMessage(null), 4000);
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
  ]);

  if (isLoading && !settings) {
    return (
      <View style={adminStyles.screen}>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={adminStyles.screen} contentContainerStyle={adminStyles.scrollContent}>
      <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
        {SUB_TABS.map((st) => {
          const active = subTab === st.key;
          return (
            <Pressable
              key={st.key}
              onPress={() => setSubTab(st.key)}
              style={[adminStyles.filterChip, active ? adminStyles.filterChipActive : adminStyles.filterChipInactive]}
            >
              <Text style={[adminStyles.filterChipText, active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive]}>{st.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {subTab === "general" && (
        <>
          <Text style={adminStyles.sectionTitle}>{t("settings_admin.property_name")}</Text>
          <FadeInViewDelayed>
            <View style={adminStyles.card}>
              <Input
                label={t("settings_admin.property_name")}
                value={propertyName}
                onChangeText={setPropertyName}
                placeholder="e.g. Stayline Hotel"
              />
              <Input
                label={t("settings_admin.address")}
                value={address}
                onChangeText={setAddress}
                placeholder="Street, city, country"
              />
              <Input
                label={t("settings_admin.contact_info")}
                value={contactInfo}
                onChangeText={setContactInfo}
                placeholder="Phone, email"
              />
            </View>
          </FadeInViewDelayed>
        </>
      )}

      {subTab === "booking" && (
        <>
          <Text style={adminStyles.sectionTitle}>{t("booking.cancellation_policy")}</Text>
          <FadeInViewDelayed>
            <View style={adminStyles.card}>
              <Input
                label="Full refund (days)"
                value={fullRefundDays}
                onChangeText={setFullRefundDays}
                placeholder="e.g. 7"
                keyboardType="numeric"
              />
              <Input
                label="Partial 50% refund (days before check-in)"
                value={partial50Days}
                onChangeText={setPartial50Days}
                placeholder="e.g. 3"
                keyboardType="numeric"
              />
              <Input
                label="Partial 25% refund (days before check-in)"
                value={partial25Days}
                onChangeText={setPartial25Days}
                placeholder="e.g. 1"
                keyboardType="numeric"
              />
            </View>
          </FadeInViewDelayed>
        </>
      )}

      {subTab === "payment" && (
        <>
          <Text style={adminStyles.sectionTitle}>Payment settings</Text>
          <FadeInViewDelayed>
            <View style={adminStyles.card}>
              <Input
                label="Payment notes (methods, currency, tax)"
                value={paymentNotes}
                onChangeText={setPaymentNotes}
                placeholder="e.g. Credit card, EGP, 14% VAT"
                multiline
              />
            </View>
          </FadeInViewDelayed>
        </>
      )}

      {subTab === "email" && (
        <>
          <Text style={adminStyles.sectionTitle}>{t("email.booking_confirmation")}</Text>
          <FadeInViewDelayed>
            <View style={adminStyles.card}>
              <Input
                label="Booking confirmation email subject"
                value={bookingConfirmationSubject}
                onChangeText={setBookingConfirmationSubject}
                placeholder="e.g. Booking Confirmation - {{reference}}"
              />
              <Input
                label="Payment receipt email subject"
                value={paymentReceiptSubject}
                onChangeText={setPaymentReceiptSubject}
                placeholder="e.g. Payment Receipt - {{reference}}"
              />
            </View>
          </FadeInViewDelayed>
        </>
      )}

      {subTab === "security" && (
        <>
          <Text style={adminStyles.sectionTitle}>Security</Text>
          <FadeInViewDelayed>
            <View style={adminStyles.card}>
              <Input
                label="Security notes (password policy, session, 2FA)"
                value={securityNotes}
                onChangeText={setSecurityNotes}
                placeholder="e.g. Session timeout 30 min, 2FA optional"
                multiline
              />
            </View>
          </FadeInViewDelayed>
        </>
      )}

      {message === "success" && (
        <Text style={[adminStyles.statLabel, { color: colors.success, marginBottom: 8 }]}>{t("common.saved") ?? "Settings saved."}</Text>
      )}
      {message === "error" && (
        <Text style={[adminStyles.statLabel, { color: colors.error, marginBottom: 8 }]}>{t("common.error") ?? "Error saving."}</Text>
      )}
      <Button title={t("common.save")} onPress={handleSave} isLoading={saving} disabled={!settings} size="lg" />
    </ScrollView>
  );
}
