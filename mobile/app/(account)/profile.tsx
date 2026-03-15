/**
 * Edit profile: full name, email, phone, DOB, language. Verification badges. Save.
 * GET/PUT profile API; fallback to auth store. RTL, i18n.
 */
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  I18nManager,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from "react-native";
import { useTranslation } from "react-i18next";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, Input } from "@/components/ui";
import { useAuthStore } from "@/store/authStore";
import { getProfile, updateProfile, type UpdateProfilePayload } from "@/services/profile.service";
import { colors } from "@/components/ui/theme";

export default function AccountProfileScreen() {
  const { t, i18n } = useTranslation();
  const { user, updateProfile: updateAuthUser } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const profile = await getProfile().catch(() => null);
      if (cancelled) return;
      if (profile) {
        setFullName(
          (profile as any).name ??
            [((profile as any).first_name as string) ?? "", ((profile as any).last_name as string) ?? ""]
              .filter(Boolean)
              .join(" ")
        );
        setEmail((profile as any).email ?? "");
        setPhone((profile as any).phone ?? "");
        setDateOfBirth((profile as any).date_of_birth ?? "");
        setEmailVerified((profile as any).email_verified ?? false);
        setPhoneVerified((profile as any).phone_verified ?? false);
      } else if (user) {
        setFullName((user as any).name ?? "");
        setEmail(user.email ?? "");
        setPhone(user.phone ?? "");
        setEmailVerified((user as any).is_verified ?? false);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload: UpdateProfilePayload = {
        name: fullName.trim() || undefined,
        phone: phone.trim() || undefined,
        date_of_birth: dateOfBirth.trim() || null,
      };
      await updateProfile(payload);
      updateAuthUser({
        name: fullName.trim() || (user?.name ?? undefined),
        phone: phone.trim() || (user?.phone ?? undefined),
      });
      Alert.alert(t("common.success"), t("profile.edit_profile"));
    } catch (e: any) {
      Alert.alert(t("common.error"), e?.message ?? t("errors.server_error"));
    } finally {
      setSaving(false);
    }
  };

  const isRTL = I18nManager.isRTL;

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-gray-50"
      contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={editStyles.card}>
        <Input
          label={t("auth.full_name")}
        value={fullName}
        onChangeText={setFullName}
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
          editable={false}
          accessibilityLabel={t("auth.email")}
        />
        {emailVerified && (
        <View
          className={`flex-row items-center mb-4 ${isRTL ? "flex-row-reverse" : ""}`}
        >
          <MaterialCommunityIcons name="check-circle" size={20} color={colors.success} />
          <Text className={`text-sm text-gray-600 ${isRTL ? "mr-2" : "ml-2"}`}>
            {t("profile.email_verified")}
          </Text>
        </View>
        )}
        <Input
          label={t("auth.phone")}
          value={phone}
          onChangeText={setPhone}
          placeholder={t("auth.phone_placeholder")}
          keyboardType="phone-pad"
          accessibilityLabel={t("auth.phone")}
        />
        {phoneVerified && (
        <View
          className={`flex-row items-center mb-4 ${isRTL ? "flex-row-reverse" : ""}`}
        >
          <MaterialCommunityIcons name="phone-check" size={20} color={colors.success} />
          <Text className={`text-sm text-gray-600 ${isRTL ? "mr-2" : "ml-2"}`}>
            {t("profile.phone_verified")}
          </Text>
        </View>
        )}
        <Input
          label={t("profile.dob")}
          value={dateOfBirth}
          onChangeText={setDateOfBirth}
          placeholder="YYYY-MM-DD"
          accessibilityLabel={t("profile.dob")}
        />
        <View className="mb-4">
        <Text className="text-gray-700 font-medium mb-1.5 text-sm">
          {t("profile.language")}
        </Text>
        <Text className="text-base text-gray-900">
          {i18n.language === "ar" ? "العربية" : i18n.language === "ur" ? "اردو" : "English"}
        </Text>
        <Text className="text-sm text-gray-500 mt-1">
          {t("profile.settings")} → {t("profile.language")}
        </Text>
        </View>

        <Button
        title={t("common.save")}
        onPress={handleSave}
        isLoading={saving}
        size="lg"
        style={editStyles.saveBtn}
      />
      </View>
    </ScrollView>
  );
}

const editStyles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  saveBtn: { marginTop: 20, minHeight: 52 },
});
