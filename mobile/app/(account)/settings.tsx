/**
 * Settings: Security (password, 2FA, sessions), Notification prefs, Language, Logout. RTL, i18n.
 */
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  Switch,
  I18nManager,
  Alert,
} from "react-native";
import { useTranslation } from "react-i18next";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Button } from "@/components/ui";
import { useAuthStore } from "@/store/authStore";
import { clearTokens } from "@/services/auth.service";
import { clearRoomsFilters } from "@/store/roomsStore";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";

const SETTINGS_NOTIF_KEY = "settings_notification_prefs";

export default function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);

  const [bookingConfirm, setBookingConfirm] = useState(true);
  const [bookingReminder, setBookingReminder] = useState(true);
  const [specialOffers, setSpecialOffers] = useState(false);
  const [newsletter, setNewsletter] = useState(false);
  const [bookingAlerts, setBookingAlerts] = useState(true);
  const [checkinReminder, setCheckinReminder] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(SETTINGS_NOTIF_KEY);
        if (cancelled || !raw) return;
        const prefs = JSON.parse(raw);
        if (prefs.bookingConfirm !== undefined) setBookingConfirm(!!prefs.bookingConfirm);
        if (prefs.bookingReminder !== undefined) setBookingReminder(!!prefs.bookingReminder);
        if (prefs.specialOffers !== undefined) setSpecialOffers(!!prefs.specialOffers);
        if (prefs.newsletter !== undefined) setNewsletter(!!prefs.newsletter);
        if (prefs.bookingAlerts !== undefined) setBookingAlerts(!!prefs.bookingAlerts);
        if (prefs.checkinReminder !== undefined) setCheckinReminder(!!prefs.checkinReminder);
      } catch (_) {}
    })();
    return () => { cancelled = true; };
  }, []);

  const handleSaveNotifications = async () => {
    setSaving(true);
    try {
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
      Alert.alert(t("common.success"), t("profile.settings_saved", { defaultValue: "Settings saved." }));
    } catch (_) {
      Alert.alert(t("common.error"), t("errors.server_error", { defaultValue: "Could not save." }));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(t("auth.logout"), t("profile.logout") + "?", [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("auth.logout"),
        style: "destructive",
        onPress: async () => {
          await clearTokens();
          clearRoomsFilters();
          logout();
          router.replace("/(auth)/login");
        },
      },
    ]);
  };

  const isRTL = I18nManager.isRTL;
  const rowClass = isRTL ? "flex-row-reverse" : "flex-row";

  return (
    <ScrollView
      className="flex-1 bg-gray-50"
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
    >
      <Text className="text-lg font-semibold text-gray-900 mb-4">
        {t("profile.settings")}
      </Text>

      {/* Security */}
      <View className="mb-6">
        <Text className="text-sm font-semibold text-gray-700 mb-3">
          {t("profile.change_password")}
        </Text>
        <View className="bg-white rounded-xl border border-gray-200 p-4">
          <Button
            title={t("profile.change_password")}
            variant="outline"
            onPress={() => router.push("/(auth)/forgot-password")}
            className="mb-0"
          />
        </View>
        <View className={`mt-3 ${rowClass} items-center justify-between bg-white rounded-xl border border-gray-200 p-4`}>
          <Text className="text-base text-gray-900">{t("profile.two_factor")}</Text>
          <Switch value={false} onValueChange={() => {}} />
        </View>
      </View>

      {/* Notifications */}
      <View className="mb-6">
        <Text className="text-sm font-semibold text-gray-700 mb-3">
          {t("profile.email_notifications")}
        </Text>
        <View className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <View className={`p-4 border-b border-gray-100 ${rowClass} items-center justify-between`}>
            <Text className="flex-1 text-gray-900">{t("notifications.booking_confirm")}</Text>
            <Switch value={bookingConfirm} onValueChange={setBookingConfirm} />
          </View>
          <View className={`p-4 border-b border-gray-100 ${rowClass} items-center justify-between`}>
            <Text className="flex-1 text-gray-900">{t("notifications.booking_reminder")}</Text>
            <Switch value={bookingReminder} onValueChange={setBookingReminder} />
          </View>
          <View className={`p-4 border-b border-gray-100 ${rowClass} items-center justify-between`}>
            <Text className="flex-1 text-gray-900">{t("notifications.special_offers")}</Text>
            <Switch value={specialOffers} onValueChange={setSpecialOffers} />
          </View>
          <View className={`p-4 ${rowClass} items-center justify-between`}>
            <Text className="flex-1 text-gray-900">{t("notifications.newsletter")}</Text>
            <Switch value={newsletter} onValueChange={setNewsletter} />
          </View>
        </View>
        <Text className="text-sm font-semibold text-gray-700 mt-4 mb-3">
          {t("profile.sms_notifications")}
        </Text>
        <View className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <View className={`p-4 border-b border-gray-100 ${rowClass} items-center justify-between`}>
            <Text className="flex-1 text-gray-900">{t("notifications.booking_alerts")}</Text>
            <Switch value={bookingAlerts} onValueChange={setBookingAlerts} />
          </View>
          <View className={`p-4 ${rowClass} items-center justify-between`}>
            <Text className="flex-1 text-gray-900">{t("notifications.checkin_reminder")}</Text>
            <Switch value={checkinReminder} onValueChange={setCheckinReminder} />
          </View>
        </View>
        <Button
          title={t("common.save")}
          variant="outline"
          className="mt-3"
          onPress={handleSaveNotifications}
          isLoading={saving}
        />
      </View>

      {/* Language */}
      <View className="mb-6">
        <Text className="text-sm font-semibold text-gray-700 mb-3">
          {t("profile.language")}
        </Text>
        <View className="bg-white rounded-xl border border-gray-200 p-4">
          <LanguageSwitcher />
        </View>
      </View>

      <Button
        title={t("auth.logout")}
        variant="danger"
        onPress={handleLogout}
      />
    </ScrollView>
  );
}
