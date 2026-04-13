/**
 * Booking stack layout. Back button, title, LanguageSwitcher in header.
 */
import { View } from "react-native";

import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { LanguageSwitcher } from "@/components/ui";

export default function BookingLayout() {
  const { t } = useTranslation();
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTitle: t("nav.bookings"),
        headerBackTitle: t("common.back"),
        headerRight: () => (
          <View style={{ marginRight: 16 }}>
            <LanguageSwitcher />
          </View>
        ),
      }}
    />
  );
}
