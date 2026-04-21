/**
 * Contact: hero, contact info, form, map, FAQ, floating WhatsApp + chat. RTL, t() for all text.
 */
import React, { useState, useCallback } from "react";

import {
  View,
  Text,
  ScrollView,
  I18nManager,
  Platform,
  StyleSheet,
  Pressable,
  Linking,
  KeyboardAvoidingView,
  ActivityIndicator,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { FAQAccordion } from "@/components/contact/FAQAccordion";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { Button, Input, MessageDialog, type MessageDialogVariant } from "@/components/ui";
import {
  submitContactForm,
  getFaqs,
  type ContactFormPayload,
  type FaqItem,
} from "@/services/contact.service";

const DEFAULT_FAQS: FaqItem[] = [
  { id: 1, question: "How do I modify or cancel my booking?", answer: "Go to Bookings in the app, select your booking, and use Cancel or contact support for changes." },
  { id: 2, question: "What is the check-in and check-out time?", answer: "Check-in is from 3:00 PM and check-out by 11:00 AM. Early or late options may be available on request." },
  { id: 3, question: "Which payment methods do you accept?", answer: "We accept major cards, PayPal, and Egyptian pounds (EGP); some properties also accept cash on arrival or local bank transfer." },
  { id: 4, question: "Is there free WiFi?", answer: "Yes, high-speed WiFi is included in all our rooms and common areas." },
];

const SUBJECT_KEYS = ["general", "booking", "payment", "maintenance", "complaint", "other"] as const;

const WHATSAPP_NUMBER = "+201221232504";
const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };
const MIN_TOUCH = 44;
const SOCIAL_LINKS = [
  { id: "facebook", icon: "facebook", url: "https://facebook.com" },
  { id: "instagram", icon: "instagram", url: "https://instagram.com" },
  { id: "twitter", icon: "twitter", url: "https://twitter.com" },
  { id: "linkedin", icon: "linkedin", url: "https://linkedin.com" },
] as const;

export default function ContactScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const isRTL = I18nManager.isRTL;
  const rowStyle = isRTL ? { flexDirection: "row-reverse" as const } : undefined;
  const textAlign = isRTL ? "right" : "left";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState<typeof SUBJECT_KEYS[number]>("general");
  const [message, setMessage] = useState("");
  const [successShown, setSuccessShown] = useState(false);
  const [messageDialog, setMessageDialog] = useState<{
    visible: boolean;
    title: string;
    message: string;
    variant: MessageDialogVariant;
  }>({ visible: false, title: "", message: "", variant: "error" });

  const { data: faqItems = [], isLoading: faqLoading } = useQuery({
    queryKey: ["faqs"],
    queryFn: getFaqs,
    staleTime: 5 * 60 * 1000,
  });
  const faqs = faqItems.length > 0 ? faqItems : DEFAULT_FAQS;

  const submitMutation = useMutation({
    mutationFn: (payload: ContactFormPayload) => submitContactForm(payload),
    onSuccess: () => {
      setSuccessShown(true);
      setName("");
      setEmail("");
      setPhone("");
      setSubject("general");
      setMessage("");
      queryClient.invalidateQueries({ queryKey: ["faqs"] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message ?? t("errors.server_error");
      setMessageDialog({
        visible: true,
        title: t("common.error"),
        message: msg,
        variant: "error",
      });
    },
  });

  const handleSubmit = useCallback(() => {
    const trimName = name.trim();
    const trimEmail = email.trim();
    const trimMessage = message.trim();
    if (trimName.length < 2) {
      setMessageDialog({
        visible: true,
        title: t("common.error"),
        message: t("errors.full_name_min"),
        variant: "error",
      });
      return;
    }
    if (!trimEmail) {
      setMessageDialog({
        visible: true,
        title: t("common.error"),
        message: t("errors.invalid_email"),
        variant: "error",
      });
      return;
    }
    if (trimMessage.length < 10) {
      setMessageDialog({
        visible: true,
        title: t("common.error"),
        message: t("errors.validation_error"),
        variant: "error",
      });
      return;
    }
    submitMutation.mutate({
      name: trimName,
      email: trimEmail,
      phone: phone.trim() || undefined,
      subject,
      message: trimMessage,
    });
  }, [name, email, phone, subject, message, submitMutation, t]);

  const openWhatsApp = useCallback(() => {
    const text = encodeURIComponent(t("contact.whatsapp_message"));
    Linking.openURL(`https://wa.me/${WHATSAPP_NUMBER}?text=${text}`).catch(() => {});
  }, [t]);

  const openChat = useCallback(() => {
    // Placeholder: open Tawk.to or similar when configured
    Linking.openURL(`mailto:info@skylineegypttours.com?subject=${encodeURIComponent(t("contact.title"))}`).catch(() => {});
  }, [t]);

  return (
    <View style={styles.page}>
      <Header title={t("contact.title")} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboardWrap}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={true}
          keyboardShouldPersistTaps="handled"
        >
          {/* Hero */}
          <View style={styles.hero}>
            <View style={styles.heroBadge}>
              <MaterialCommunityIcons name="headset" size={28} color="#1e40af" />
            </View>
            <Text style={styles.heroTitle}>{t("contact.title")}</Text>
            <Text style={styles.heroSubtitle}>{t("contact.subtitle")}</Text>
          </View>

          {/* Contact info - professional card grid */}
          <View style={styles.contactSection}>
            <Text style={[styles.contactSectionTitle, { textAlign: textAlign as "left" }]}>
              {t("contact.company_name")}
            </Text>
            <View style={[styles.contactGrid, rowStyle]}>
              <View style={[styles.contactItemCard, isRTL && styles.contactItemCardRTL]}>
                <View style={styles.contactItemIconWrap}>
                  <MaterialCommunityIcons name="map-marker" size={24} color="#1e40af" />
                </View>
                <Text style={styles.contactItemLabel}>{t("contact.address")}</Text>
                <Text style={[styles.contactItemValue, { textAlign }]}>Rock Residence, 8 El Forsen Building-Ankara Street-Sheraton-Heliopolis, Cairo Governorate 1179</Text>
              </View>
              <Pressable
                onPress={() => Linking.openURL("tel:+20 122 1232504")}
                hitSlop={HIT_SLOP}
                style={({ pressed }) => [
                  styles.contactItemCard,
                  isRTL && styles.contactItemCardRTL,
                  pressed && styles.contactItemPressed,
                ]}
                accessibilityRole="link"
                accessibilityLabel={t("contact.phone")}
              >
                <View style={styles.contactItemIconWrap}>
                  <MaterialCommunityIcons name="phone" size={24} color="#1e40af" />
                </View>
                <Text style={styles.contactItemLabel}>{t("contact.phone")}</Text>
                <Text style={[styles.contactItemValue, styles.contactItemLink, { textAlign }]}>+20 122 1232504</Text>
              </Pressable>
              <Pressable
                onPress={() => Linking.openURL("mailto:info@skylineegypttours.com")}
                hitSlop={HIT_SLOP}
                style={({ pressed }) => [
                  styles.contactItemCard,
                  isRTL && styles.contactItemCardRTL,
                  pressed && styles.contactItemPressed,
                ]}
                accessibilityRole="link"
                accessibilityLabel={t("contact.email")}
              >
                <View style={styles.contactItemIconWrap}>
                  <MaterialCommunityIcons name="email-outline" size={24} color="#1e40af" />
                </View>
                <Text style={styles.contactItemLabel}>{t("contact.email")}</Text>
                <Text style={[styles.contactItemValue, styles.contactItemLink, { textAlign }]}>info@skylineegypttours.com</Text>
              </Pressable>
              <View style={[styles.contactItemCard, styles.contactItemCardWide, isRTL && styles.contactItemCardRTL]}>
                <View style={styles.contactItemIconWrap}>
                  <MaterialCommunityIcons name="clock-outline" size={24} color="#1e40af" />
                </View>
                <Text style={styles.contactItemLabel}>{t("contact.business_hours")}</Text>
                <Text style={[styles.contactItemValue, { textAlign }]}>Sunday–Thursday: 9:00–18:00</Text>
              </View>
              <View style={[styles.contactItemCard, styles.contactItemCardWide, isRTL && styles.contactItemCardRTL]}>
                <View style={[styles.contactItemIconWrap, styles.contactItemIconEmergency]}>
                  <MaterialCommunityIcons name="phone-alert" size={24} color="#fff" />
                </View>
                <Text style={styles.contactItemLabel}>{t("contact.emergency")}</Text>
                <Text style={[styles.contactItemValue, { textAlign }]}>+20 122 1232504</Text>
              </View>
            </View>
          </View>

          {/* Form */}
          <View style={styles.formSection}>
            <View style={styles.formSectionHeader}>
              <View style={styles.formSectionIconWrap}>
                <MaterialCommunityIcons name="email-edit-outline" size={26} color="#1e40af" />
              </View>
              <Text style={[styles.formSectionTitle, { textAlign: textAlign as "left" }]}>
                {t("contact.send_message") || "Send us a message"}
              </Text>
              <Text style={[styles.formSectionSubtitle, { textAlign: textAlign as "left" }]}>
                {t("contact.form_hint") || "Fill in your details and we'll get back to you shortly."}
              </Text>
            </View>
            {successShown ? (
              <View style={styles.successBlock}>
                <View style={styles.successIconWrap}>
                  <MaterialCommunityIcons name="check-circle" size={56} color="#16a34a" />
                </View>
                <Text style={styles.successTitle}>{t("contact.success")}</Text>
                <Text style={styles.successSubtitle}>{t("contact.success_subtitle") || "We'll get back to you soon."}</Text>
                <Button
                  title={t("common.close")}
                  onPress={() => setSuccessShown(false)}
                  variant="outline"
                  className="mt-4"
                />
              </View>
            ) : (
              <>
                <Input
                  label={t("auth.full_name")}
                  value={name}
                  onChangeText={setName}
                  placeholder={t("auth.full_name_placeholder")}
                  accessibilityLabel={t("auth.full_name")}
                />
                <Input
                  label={t("auth.email")}
                  value={email}
                  onChangeText={setEmail}
                  placeholder={t("auth.email_placeholder")}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  accessibilityLabel={t("auth.email")}
                />
                <Input
                  label={t("auth.phone")}
                  value={phone}
                  onChangeText={setPhone}
                  placeholder={t("auth.phone_placeholder")}
                  keyboardType="phone-pad"
                  accessibilityLabel={t("auth.phone")}
                />
                <View style={styles.subjectBlock}>
                  <Text style={[styles.subjectLabel, { textAlign: textAlign as "left" }]}>{t("contact.subject.general")}</Text>
                  <View style={[styles.subjectChipRow, rowStyle]}>
                    {SUBJECT_KEYS.map((key) => (
                      <Pressable
                        key={key}
                        onPress={() => setSubject(key)}
                        hitSlop={HIT_SLOP}
                        style={({ pressed }) => [
                          styles.subjectChip,
                          subject === key ? styles.subjectChipActive : styles.subjectChipInactive,
                          pressed && styles.subjectChipPressed,
                        ]}
                      >
                        <Text style={subject === key ? styles.subjectChipTextActive : styles.subjectChipText}>
                          {t(`contact.subject.${key}`)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
                <Input
                  label={t("contact.message")}
                  value={message}
                  onChangeText={setMessage}
                  placeholder={t("contact.message_min")}
                  multiline
                  numberOfLines={4}
                  accessibilityLabel={t("contact.message")}
                />
                <Text style={[styles.attachmentHint, { textAlign: textAlign as "left" }]}>{t("contact.attachment")}</Text>
                <Button
                  title={submitMutation.isPending ? "" : t("contact.submit")}
                  onPress={handleSubmit}
                  variant="primary"
                  disabled={submitMutation.isPending}
                  isLoading={submitMutation.isPending}
                />
              </>
            )}
          </View>

          {/* Map */}
          <View style={styles.mapSection}>
            <Pressable
              onPress={() => Linking.openURL("https://maps.google.com")}
              hitSlop={HIT_SLOP}
              style={({ pressed }) => [styles.mapCard, pressed && styles.mapCardPressed]}
              accessibilityRole="button"
              accessibilityLabel={t("contact.directions")}
            >
              <View style={styles.mapIconWrap}>
                <MaterialCommunityIcons name="map-marker-radius" size={32} color="#1e40af" />
              </View>
              <Text style={styles.mapTitle}>{t("contact.directions")}</Text>
              <Text style={styles.mapSubtitle}>{t("contact.directions_subtitle") || "Open in Google Maps"}</Text>
            </Pressable>
          </View>

          {/* FAQ */}
          <View style={styles.faqSection}>
            <View style={styles.faqSectionHeader}>
              <View style={styles.faqSectionIconWrap}>
                <MaterialCommunityIcons name="help-circle-outline" size={26} color="#1e40af" />
              </View>
              <Text style={[styles.faqSectionTitle, { textAlign: textAlign as "left" }]}>
                {t("faq.title") || "Frequently asked questions"}
              </Text>
            </View>
            {faqLoading ? (
              <ActivityIndicator size="small" color="#1e40af" style={{ marginVertical: 24 }} />
            ) : (
              <FAQAccordion
                items={faqs}
                searchPlaceholder={t("faq.search")}
                onStillNeedHelp={() => {}}
              />
            )}
          </View>

          {/* Social */}
          <View style={styles.socialSection}>
            <View style={styles.socialSectionHeader}>
              <View style={styles.socialSectionIconWrap}>
                <MaterialCommunityIcons name="share-variant" size={26} color="#1e40af" />
              </View>
              <Text style={[styles.socialSectionTitle, { textAlign: textAlign as "left" }]}>
                {t("social.follow") || "Follow us"}
              </Text>
            </View>
            <View style={[styles.socialRow, rowStyle]}>
              {SOCIAL_LINKS.map(({ id, icon, url }) => (
                <Pressable
                  key={id}
                  onPress={() => Linking.openURL(url)}
                  hitSlop={HIT_SLOP}
                  style={({ pressed }) => [styles.socialBtn, pressed && styles.socialBtnPressed]}
                  accessibilityRole="link"
                  accessibilityLabel={t(`social.${id}`)}
                >
                  <MaterialCommunityIcons name={icon as any} size={26} color="#1e40af" />
                </Pressable>
              ))}
            </View>
          </View>

          <Footer />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Floating WhatsApp */}
      <Pressable
        onPress={openWhatsApp}
        hitSlop={HIT_SLOP}
        style={({ pressed }) => [
          styles.floatingBtn,
          styles.floatingWhatsApp,
          isRTL ? styles.floatingBtnRTL : styles.floatingBtnRight,
          pressed && styles.floatingBtnPressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel="WhatsApp"
      >
        <MaterialCommunityIcons name="whatsapp" size={28} color="#fff" />
      </Pressable>

      {/* Floating Chat */}
      <Pressable
        onPress={openChat}
        hitSlop={HIT_SLOP}
        style={({ pressed }) => [
          styles.floatingBtn,
          styles.floatingChat,
          isRTL ? styles.floatingChatRTL : styles.floatingChatRight,
          pressed && styles.floatingBtnPressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={t("contact.title")}
      >
        <MaterialCommunityIcons name="chat-processing" size={26} color="#fff" />
      </Pressable>

      <MessageDialog
        visible={messageDialog.visible}
        title={messageDialog.title}
        message={messageDialog.message}
        variant={messageDialog.variant}
        onDismiss={() => setMessageDialog((d) => ({ ...d, visible: false }))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f1f5f9" },
  keyboardWrap: { flex: 1 },
  scrollView: {
    flex: 1,
    minHeight: 0,
    ...(Platform.OS === "web" ? { overflow: "auto" as any } : {}),
  },
  scrollContent: {
    paddingBottom: 24,
  },
  hero: {
    backgroundColor: "#1e40af",
    paddingVertical: 36,
    paddingHorizontal: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    alignItems: "center",
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 14px rgba(30,64,175,0.35)" } : {}),
  },
  heroBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  heroTitle: { fontSize: 28, fontWeight: "800", color: "#fff", textAlign: "center", marginBottom: 8, letterSpacing: 0.5 },
  heroSubtitle: { fontSize: 17, color: "rgba(255,255,255,0.92)", textAlign: "center", maxWidth: 320 },
  contactSection: {
    marginHorizontal: 16,
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 24,
    backgroundColor: "#fff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(0,0,0,0.06)" } : { elevation: 3 }),
  },
  contactSectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0f172a",
    marginBottom: 20,
  },
  contactGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -8,
  },
  contactItemCard: {
    width: "50%",
    paddingHorizontal: 8,
    marginBottom: 16,
    minWidth: 140,
  },
  contactItemCardWide: { width: "100%" },
  contactItemCardRTL: { alignSelf: "flex-end" },
  contactItemIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "rgba(30,64,175,0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  contactItemIconEmergency: { backgroundColor: "#dc2626" },
  contactItemLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  contactItemValue: { fontSize: 15, color: "#1e293b", fontWeight: "500" },
  contactItemLink: { color: "#1e40af" },
  contactItemPressed: { opacity: 0.85 },
  formSection: {
    marginHorizontal: 16,
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 24,
    backgroundColor: "#fff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(0,0,0,0.06)" } : { elevation: 3 }),
  },
  formSectionHeader: { marginBottom: 20 },
  formSectionIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "rgba(30,64,175,0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  formSectionTitle: { fontSize: 20, fontWeight: "700", color: "#0f172a", marginBottom: 4 },
  formSectionSubtitle: { fontSize: 14, color: "#64748b", marginBottom: 4 },
  successBlock: { alignItems: "center", paddingVertical: 32 },
  successIconWrap: { marginBottom: 16 },
  successTitle: { fontSize: 18, fontWeight: "700", color: "#0f172a", textAlign: "center", marginBottom: 8 },
  successSubtitle: { fontSize: 15, color: "#64748b", textAlign: "center" },
  subjectBlock: { marginBottom: 20 },
  subjectLabel: { fontSize: 13, fontWeight: "600", color: "#475569", marginBottom: 10 },
  subjectChipRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  subjectChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: MIN_TOUCH,
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1.5,
  },
  subjectChipActive: { backgroundColor: "#1e40af", borderColor: "#1e40af" },
  subjectChipInactive: { backgroundColor: "#fff", borderColor: "#e2e8f0" },
  subjectChipPressed: { opacity: 0.9 },
  subjectChipText: { fontSize: 14, fontWeight: "500", color: "#475569" },
  subjectChipTextActive: { fontSize: 14, fontWeight: "600", color: "#fff" },
  attachmentHint: { fontSize: 12, color: "#94a3b8", marginBottom: 16 },
  mapSection: { marginHorizontal: 16, marginTop: 20, paddingHorizontal: 0, paddingVertical: 0 },
  mapCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingVertical: 28,
    paddingHorizontal: 24,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 160,
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(0,0,0,0.06)" } : { elevation: 3 }),
  },
  mapCardPressed: { opacity: 0.92 },
  mapIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: "rgba(30,64,175,0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  mapTitle: { fontSize: 18, fontWeight: "700", color: "#0f172a", marginBottom: 4 },
  mapSubtitle: { fontSize: 14, color: "#64748b" },
  faqSection: {
    marginHorizontal: 16,
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 24,
    backgroundColor: "#fff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(0,0,0,0.06)" } : { elevation: 3 }),
  },
  faqSectionHeader: { marginBottom: 20 },
  faqSectionIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "rgba(30,64,175,0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  faqSectionTitle: { fontSize: 20, fontWeight: "700", color: "#0f172a" },
  socialSection: {
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 8,
    paddingHorizontal: 20,
    paddingVertical: 24,
    backgroundColor: "#fff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(0,0,0,0.06)" } : { elevation: 3 }),
  },
  socialSectionHeader: { marginBottom: 20 },
  socialSectionIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "rgba(30,64,175,0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  socialSectionTitle: { fontSize: 20, fontWeight: "700", color: "#0f172a" },
  socialRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 16 },
  socialBtn: {
    width: 52,
    height: 52,
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    borderRadius: 16,
    backgroundColor: "rgba(30,64,175,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  socialBtnPressed: { opacity: 0.85 },
  floatingBtn: {
    position: "absolute",
    width: 56,
    height: 56,
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    borderRadius: 9999,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 2px 8px rgba(0,0,0,0.25)" }
      : { elevation: 8, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4 }),
  },
  floatingBtnRight: { right: 24, bottom: 24 },
  floatingBtnRTL: { left: 24, bottom: 24 },
  floatingWhatsApp: { backgroundColor: "#25D366" },
  floatingChat: { backgroundColor: "#6b7280" },
  floatingChatRight: { right: 24, bottom: 96 },
  floatingChatRTL: { left: 24, bottom: 96 },
  floatingBtnPressed: { opacity: 0.9 },
});
