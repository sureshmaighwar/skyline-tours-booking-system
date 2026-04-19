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
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { z } from "zod";

import { Input, PhoneInput, Toast, MessageDialog, type MessageDialogVariant } from "@/components/ui";
import { FadeInView, SlideUpViewDelayed } from "@/components/ui/Animated";
import { DatePickerModal } from "@/components/ui/DatePickerModal";
import { colors, spacing, radius, shadows, typography } from "@/components/ui/theme";
import { DEFAULT_COUNTRY } from "@/data/countries";
import { splitE164ForDisplay } from "@/utils/splitE164ForDisplay";
import { getProfile, updateProfile, type UpdateProfilePayload } from "@/services/profile.service";
import { useAuthStore } from "@/store/authStore";

const STAGGER_MS = 90;
const ADDRESS_STORAGE_KEY = "stayline_profile_address";

const nameSchema = z.string().min(1, "errors.validation_error");
const emailSchema = z.string().email("errors.invalid_email");

export default function EditProfileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  /** Side-by-side buttons only when there is enough width so labels never clip (web + tablet). */
  const actionsRow = winW >= 600;
  const maxContentW = Math.min(560, Math.max(320, winW - spacing[4] * 2));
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
        const sp = splitE164ForDisplay(ph);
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
          const sp = splitE164ForDisplay(uPhone);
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
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 200 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <FadeInView>
          <View style={[styles.cardShell, { maxWidth: maxContentW }]}>
            <View style={styles.heroBand} />
            <View style={styles.heroContent}>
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
                  <MaterialCommunityIcons name="camera" size={20} color={colors.white} />
                </View>
              </Pressable>
              <Text style={[styles.heroSubtitle, isRTL && styles.rtl]} numberOfLines={2}>
                {t("profile.edit_profile_subtitle")}
              </Text>
            </View>

            <View style={styles.formBlock}>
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
          </View>
        </FadeInView>
      </ScrollView>

      <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <View
          style={[
            styles.actionsInner,
            actionsRow ? styles.actionsInnerRow : styles.actionsInnerCol,
            actionsRow && isRTL && styles.actionsRowRtl,
          ]}
        >
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel={t("common.cancel")}
            style={({ pressed }) => [
              styles.btnSecondary,
              actionsRow ? styles.btnHalf : styles.btnFull,
              pressed && styles.btnSecondaryPressed,
              Platform.OS === "web" && styles.cursorPointer,
            ]}
          >
            <Text style={styles.btnSecondaryLabel}>{t("common.cancel")}</Text>
          </Pressable>
          <Pressable
            onPress={handleSave}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel={t("common.save")}
            style={({ pressed }) => [
              styles.btnPrimary,
              actionsRow ? styles.btnHalf : styles.btnFull,
              (pressed || saving) && styles.btnPrimaryPressed,
              saving && styles.btnPrimaryDisabled,
              Platform.OS === "web" && styles.cursorPointer,
            ]}
          >
            {saving ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.btnPrimaryLabel}>{t("common.save")}</Text>
            )}
          </Pressable>
        </View>
        <Pressable
          onPress={() => router.push("/(tabs)/")}
          style={({ pressed }) => [styles.homeLink, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <MaterialCommunityIcons name="home-variant-outline" size={18} color={colors.primary} />
          <Text style={styles.homeLinkText}>{t("profile.customer_dashboard")}</Text>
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
  flex: { flex: 1, backgroundColor: colors.gray100 },
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.gray100 },
  scroll: { flex: 1 },
  scrollContent: {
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
    ...(Platform.OS === "web"
      ? ({ boxShadow: "0 12px 40px rgba(30, 58, 138, 0.1)" } as object)
      : {}),
  },
  heroBand: {
    height: 112,
    width: "100%",
    backgroundColor: colors.primaryDark,
    borderBottomLeftRadius: radius["2xl"],
    borderBottomRightRadius: radius["2xl"],
  },
  heroContent: {
    alignItems: "center",
    marginTop: -56,
    paddingHorizontal: spacing[5],
    paddingBottom: spacing[2],
  },
  heroSubtitle: {
    ...typography.sm,
    color: colors.gray600,
    textAlign: "center",
    marginTop: spacing[3],
    maxWidth: 280,
    lineHeight: 20,
  },
  formBlock: {
    paddingHorizontal: spacing[5],
    paddingBottom: spacing[5],
    paddingTop: spacing[2],
  },
  photoWrap: {
    alignSelf: "center",
  },
  photoImage: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: colors.gray200,
    borderWidth: 4,
    borderColor: colors.white,
    ...shadows.lg,
  },
  photoPlaceholder: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: colors.primaryLight + "40",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: colors.white,
    ...shadows.lg,
  },
  photoInitials: { fontSize: 36, fontWeight: "800", color: colors.primaryDark },
  cameraBadge: {
    position: "absolute",
    right: 2,
    bottom: 2,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.white,
    ...shadows.sm,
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
    paddingTop: spacing[3],
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...(Platform.OS === "web"
      ? ({ boxShadow: "0 -4px 24px rgba(0,0,0,0.06)" } as object)
      : {}),
    ...shadows.sm,
  },
  actionsInner: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    gap: 12,
  },
  actionsInnerRow: {
    flexDirection: "row",
    alignItems: "stretch",
    justifyContent: "center",
  },
  actionsInnerCol: {
    flexDirection: "column",
    alignItems: "stretch",
  },
  actionsRowRtl: {
    flexDirection: "row-reverse",
  },
  btnFull: {
    width: "100%",
    minHeight: 52,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.lg,
  },
  btnHalf: {
    flex: 1,
    minWidth: 120,
    minHeight: 52,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.lg,
  },
  btnPrimary: {
    backgroundColor: colors.primary,
    ...shadows.sm,
  },
  btnPrimaryPressed: { opacity: 0.92 },
  btnPrimaryDisabled: { opacity: 0.75 },
  btnPrimaryLabel: {
    ...typography.base,
    fontWeight: "800",
    color: colors.white,
    fontSize: 16,
  },
  btnSecondary: {
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  btnSecondaryPressed: { backgroundColor: colors.gray50 },
  btnSecondaryLabel: {
    ...typography.base,
    fontWeight: "700",
    color: colors.primary,
    fontSize: 16,
  },
  cursorPointer: Platform.OS === "web" ? ({ cursor: "pointer" } as object) : {},
  homeLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: spacing[3],
    marginTop: 2,
  },
  homeLinkText: { fontSize: 14, fontWeight: "700", color: colors.primary },
  rtl: { writingDirection: "rtl", textAlign: "right" },
  rowReverse: { flexDirection: "row-reverse" },
});
