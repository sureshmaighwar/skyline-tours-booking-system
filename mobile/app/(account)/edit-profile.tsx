/**
 * Edit profile: photo area, first/last name, email/phone, DOB, address. Validation, toast, animations.
 */
import React, { useEffect, useState, useCallback } from "react";

import {
  View,
  Text,
  ScrollView,
  Pressable,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
  Platform,
  TextInput,
  Image,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { z } from "zod";

import { Input, PhoneInput, Toast, MessageDialog, type MessageDialogVariant } from "@/components/ui";
import { FadeInView, SlideUpViewDelayed, AnimatedButton } from "@/components/ui/Animated";
import { DatePickerModal } from "@/components/ui/DatePickerModal";
import { colors, spacing, radius, shadows, typography } from "@/components/ui/theme";
import { COUNTRIES, DEFAULT_COUNTRY } from "@/data/countries";
import { getProfile, updateProfile, type UpdateProfilePayload } from "@/services/profile.service";
import { useAuthStore } from "@/store/authStore";

const STAGGER_MS = 90;
const ADDRESS_STORAGE_KEY = "stayline_profile_address";

function splitStoredPhone(full: string): { dial: string; national: string } {
  const trimmed = (full || "").trim();
  if (!trimmed) return { dial: DEFAULT_COUNTRY.dialCode, national: "" };
  const sorted = [...COUNTRIES].sort((a, b) => b.dialCode.length - a.dialCode.length);
  for (const c of sorted) {
    if (trimmed.startsWith(c.dialCode)) {
      return { dial: c.dialCode, national: trimmed.slice(c.dialCode.length).replace(/\D/g, "") };
    }
  }
  return { dial: DEFAULT_COUNTRY.dialCode, national: trimmed.replace(/\D/g, "") };
}

const nameSchema = z.string().min(1, "errors.validation_error");
const emailSchema = z.string().email("errors.invalid_email");

export default function EditProfileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, updateProfile: updateAuthUser } = useAuthStore();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneDial, setPhoneDial] = useState(DEFAULT_COUNTRY.dialCode);
  const [phoneNational, setPhoneNational] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [dobPickerOpen, setDobPickerOpen] = useState(false);
  const [address, setAddress] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ visible: boolean; message: string }>({ visible: false, message: "" });
  const [messageDialog, setMessageDialog] = useState<{
    visible: boolean;
    title: string;
    message: string;
    variant: MessageDialogVariant;
  }>({ visible: false, title: "", message: "", variant: "info" });

  const fullPhone = `${phoneDial}${phoneNational.replace(/\D/g, "")}`;
  const isRTL = I18nManager.isRTL;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const profile = await getProfile().catch(() => null);
      const addr = await AsyncStorage.getItem(ADDRESS_STORAGE_KEY).catch(() => null);
      if (cancelled) return;
      if (profile) {
        const fn =
          profile.firstname ??
          (profile as { first_name?: string }).first_name ??
          "";
        const ln =
          profile.lastname ?? (profile as { last_name?: string }).last_name ?? "";
        if (fn || ln) {
          setFirstName(fn);
          setLastName(ln);
        } else {
          const n = (profile as { name?: string }).name ?? "";
          const parts = n.trim().split(/\s+/);
          setFirstName(parts[0] ?? "");
          setLastName(parts.slice(1).join(" "));
        }
        setEmail(profile.email ?? "");
        const ph = profile.mobile ?? profile.phone ?? "";
        const sp = splitStoredPhone(ph);
        setPhoneDial(sp.dial);
        setPhoneNational(sp.national);
        setDateOfBirth((profile.date_of_birth as string) ?? "");
        setEmailVerified(!!(profile as { email_verified?: boolean }).email_verified);
        setPhoneVerified(!!(profile as { phone_verified?: boolean }).phone_verified);
        if ((profile as { avatar?: string | null }).avatar) {
          setAvatarUri(String((profile as { avatar?: string }).avatar));
        }
      } else if (user) {
        const n = (user as { name?: string }).name ?? "";
        const parts = n.trim().split(/\s+/);
        setFirstName(parts[0] ?? "");
        setLastName(parts.slice(1).join(" "));
        setEmail(user.email ?? "");
        const uPhone = (user as { mobile?: string; phone?: string }).mobile ?? (user as { phone?: string }).phone;
        if (uPhone) {
          const sp = splitStoredPhone(uPhone);
          setPhoneDial(sp.dial);
          setPhoneNational(sp.national);
        }
        setEmailVerified(!!(user as { is_verified?: boolean }).is_verified);
      }
      if (addr) setAddress(addr);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const validate = useCallback(() => {
    const e: Record<string, string> = {};
    if (!nameSchema.safeParse(firstName.trim()).success) e.firstName = t("errors.validation_error");
    if (!nameSchema.safeParse(lastName.trim()).success) e.lastName = t("errors.validation_error");
    if (!emailSchema.safeParse(email.trim()).success) e.email = t("errors.invalid_email");
    if (fullPhone.replace(/\D/g, "").length < 8) e.phone = t("errors.phone_invalid");
    setErrors(e);
    return Object.keys(e).length === 0;
  }, [firstName, lastName, email, fullPhone, t]);

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const payload: UpdateProfilePayload = {
        firstname: firstName.trim(),
        lastname: lastName.trim(),
        mobile: fullPhone,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: fullPhone,
        date_of_birth: dateOfBirth.trim() || null,
      };
      await updateProfile(payload);
      await AsyncStorage.setItem(ADDRESS_STORAGE_KEY, address.trim());
      await queryClient.invalidateQueries({ queryKey: ["profile", "me"] });
      updateAuthUser({
        name: `${firstName.trim()} ${lastName.trim()}`.trim(),
        firstname: firstName.trim(),
        lastname: lastName.trim(),
        mobile: fullPhone,
        phone: fullPhone,
      } as Parameters<typeof updateAuthUser>[0]);
      setToast({ visible: true, message: t("profile.profile_saved") });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t("errors.server_error");
      setMessageDialog({
        visible: true,
        title: t("common.error"),
        message: msg,
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const onPhotoPress = () => {
    setMessageDialog({
      visible: true,
      title: t("profile.photo_picker_title"),
      message: t("profile.photo_picker_message"),
      variant: "info",
    });
  };

  const dobDate = dateOfBirth ? new Date(dateOfBirth + "T12:00:00") : null;

  if (loading) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 100 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <FadeInView>
          <View style={styles.card}>
            <Pressable
              onPress={onPhotoPress}
              style={styles.photoWrap}
              accessibilityRole="button"
              accessibilityLabel={t("profile.change_photo")}
            >
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.photoImage} accessibilityIgnoresInvertColors />
              ) : (
                <View style={styles.photoPlaceholder}>
                  <Text style={styles.photoInitials}>
                    {(firstName[0] ?? "?").toUpperCase()}
                    {(lastName[0] ?? "").toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={styles.cameraBadge}>
                <MaterialCommunityIcons name="camera" size={22} color={colors.white} />
              </View>
            </Pressable>

            <SlideUpViewDelayed delayMs={STAGGER_MS}>
              <Input
                label={t("auth.first_name")}
                value={firstName}
                onChangeText={(v) => {
                  setFirstName(v);
                  if (v.trim()) setErrors((x) => ({ ...x, firstName: "" }));
                }}
                error={errors.firstName}
                placeholder={t("auth.enter_first_name")}
                accessibilityLabel={t("auth.first_name")}
                leftIcon={<MaterialCommunityIcons name="account-outline" size={22} color={colors.gray500} />}
              />
            </SlideUpViewDelayed>
            <SlideUpViewDelayed delayMs={STAGGER_MS * 2}>
              <Input
                label={t("auth.last_name")}
                value={lastName}
                onChangeText={(v) => {
                  setLastName(v);
                  if (v.trim()) setErrors((x) => ({ ...x, lastName: "" }));
                }}
                error={errors.lastName}
                placeholder={t("auth.enter_last_name")}
                accessibilityLabel={t("auth.last_name")}
                leftIcon={<MaterialCommunityIcons name="account-outline" size={22} color={colors.gray500} />}
              />
            </SlideUpViewDelayed>
            <SlideUpViewDelayed delayMs={STAGGER_MS * 3}>
              <Input
                label={t("auth.email")}
                value={email}
                onChangeText={setEmail}
                placeholder={t("auth.email_placeholder")}
                keyboardType="email-address"
                autoCapitalize="none"
                error={errors.email}
                editable={false}
                accessibilityLabel={t("auth.email")}
                leftIcon={<MaterialCommunityIcons name="email-outline" size={22} color={colors.gray500} />}
                rightIcon={
                  emailVerified ? (
                    <MaterialCommunityIcons name="check-decagram" size={22} color={colors.success} />
                  ) : undefined
                }
              />
            </SlideUpViewDelayed>
            <SlideUpViewDelayed delayMs={STAGGER_MS * 4}>
              <PhoneInput
                label={t("auth.phone")}
                value={phoneNational}
                dialCode={phoneDial}
                onDialCodeChange={setPhoneDial}
                onChangeText={(v) => {
                  setPhoneNational(v);
                  setErrors((x) => ({ ...x, phone: "" }));
                }}
                error={errors.phone}
                placeholder={t("auth.phone_placeholder")}
                accessibilityLabel={t("auth.phone")}
              />
              {phoneVerified ? (
                <View style={[styles.inlineBadge, isRTL && styles.rowReverse]}>
                  <MaterialCommunityIcons name="check-circle" size={16} color={colors.success} />
                  <Text style={styles.inlineBadgeText}>{t("profile.phone_verified")}</Text>
                </View>
              ) : null}
            </SlideUpViewDelayed>
            <SlideUpViewDelayed delayMs={STAGGER_MS * 5}>
              <Text style={[styles.label, isRTL && styles.rtl]}>{t("profile.dob")}</Text>
              <Pressable
                onPress={() => setDobPickerOpen(true)}
                style={[styles.dobRow, isRTL && styles.rowReverse]}
                accessibilityRole="button"
                accessibilityLabel={t("profile.dob")}
              >
                <MaterialCommunityIcons name="calendar-outline" size={22} color={colors.gray500} />
                <Text style={[styles.dobText, isRTL && styles.rtl]}>
                  {dateOfBirth || t("ui.select_date")}
                </Text>
              </Pressable>
            </SlideUpViewDelayed>
            <SlideUpViewDelayed delayMs={STAGGER_MS * 6}>
              <Text style={[styles.label, isRTL && styles.rtl]}>{t("payment.street_address")}</Text>
              <View style={[styles.addressBox, isRTL && styles.rowReverse]}>
                <MaterialCommunityIcons name="map-marker-outline" size={22} color={colors.gray500} />
                <TextInput
                  value={address}
                  onChangeText={setAddress}
                  placeholder={t("payment.street_address")}
                  placeholderTextColor={colors.gray500}
                  style={[styles.addressInput, isRTL && styles.rtl]}
                  multiline
                  accessibilityLabel={t("payment.street_address")}
                />
              </View>
              <Text style={styles.hint}>{t("profile.address_local_hint")}</Text>
            </SlideUpViewDelayed>
          </View>
        </FadeInView>
      </ScrollView>

      <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <AnimatedButton onPress={handleSave} style={styles.saveWrap} accessibilityRole="button">
          <View style={[styles.saveBtn, saving && styles.saveBtnDisabled]}>
            {saving ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.saveText}>{t("common.save")}</Text>
            )}
          </View>
        </AnimatedButton>
        <Pressable
          onPress={() => router.back()}
          style={styles.cancelBtn}
          accessibilityRole="button"
          accessibilityLabel={t("common.cancel")}
        >
          <Text style={styles.cancelText}>{t("common.cancel")}</Text>
        </Pressable>
      </View>

      <DatePickerModal
        visible={dobPickerOpen}
        onClose={() => setDobPickerOpen(false)}
        selectedDate={dobDate && !Number.isNaN(dobDate.getTime()) ? dobDate : new Date(1990, 0, 1)}
        onSelect={(d) => {
          const y = d.getFullYear();
          const m = String(d.getMonth() + 1).padStart(2, "0");
          const day = String(d.getDate()).padStart(2, "0");
          setDateOfBirth(`${y}-${m}-${day}`);
          setDobPickerOpen(false);
        }}
        maxDate={new Date()}
        minDate={new Date(1920, 0, 1)}
        title={t("profile.dob")}
      />

      <Toast
        visible={toast.visible}
        message={toast.message}
        variant="success"
        position="top"
        onDismiss={() => setToast((x) => ({ ...x, visible: false }))}
        autoDismissMs={3500}
      />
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
  flex: { flex: 1, backgroundColor: colors.gray50 },
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.gray50 },
  scroll: { flex: 1 },
  scrollContent: { padding: spacing[4] },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing[5],
    ...shadows.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 8px 32px rgba(0,0,0,0.08)" } as object) : {}),
  },
  photoWrap: { alignSelf: "center", marginBottom: spacing[5] },
  photoImage: { width: 120, height: 120, borderRadius: 60, backgroundColor: colors.gray200 },
  photoPlaceholder: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.primaryLight + "33",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.white,
    ...shadows.md,
  },
  photoInitials: { fontSize: 40, fontWeight: "800", color: colors.primary },
  cameraBadge: {
    position: "absolute",
    right: 4,
    bottom: 4,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.white,
  },
  label: { fontSize: 14, fontWeight: "600", color: colors.gray700, marginBottom: 8 },
  dobRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    marginBottom: 16,
    backgroundColor: colors.white,
  },
  dobText: { flex: 1, fontSize: 16, color: colors.gray900 },
  addressBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.md,
    padding: 12,
    gap: 8,
    minHeight: 100,
    backgroundColor: colors.white,
  },
  addressInput: { flex: 1, fontSize: 16, color: colors.gray900, minHeight: 80, textAlignVertical: "top" },
  hint: { fontSize: 12, color: colors.gray500, marginTop: -8, marginBottom: 8 },
  inlineBadge: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: -8, marginBottom: 12 },
  inlineBadgeText: { fontSize: 12, color: colors.success, fontWeight: "600" },
  actions: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing[4],
    paddingTop: 12,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...shadows.sm,
  },
  saveWrap: { width: "100%" },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    minHeight: 48,
    ...shadows.sm,
  },
  saveBtnDisabled: { opacity: 0.7 },
  saveText: { ...typography.base, fontWeight: "800", color: colors.white, fontSize: 16 },
  cancelBtn: {
    marginTop: 10,
    alignItems: "center",
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 12,
    minHeight: 48,
    justifyContent: "center",
  },
  cancelText: { color: colors.primary, fontWeight: "700", fontSize: 16 },
  rtl: { writingDirection: "rtl", textAlign: "right" },
  rowReverse: { flexDirection: "row-reverse" },
});
