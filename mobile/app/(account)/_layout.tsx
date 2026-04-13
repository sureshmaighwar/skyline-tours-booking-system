/**
 * Account stack layout. i18n titles, back button.
 */
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

export default function AccountLayout() {
  const { t } = useTranslation();
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerBackTitle: t("common.back"),
      }}
    >
      <Stack.Screen name="profile" options={{ title: t("profile.title") }} />
      <Stack.Screen name="edit-profile" options={{ title: t("profile.edit_profile") }} />
      <Stack.Screen name="change-password" options={{ title: t("profile.change_password") }} />
      <Stack.Screen
        name="bookings"
        options={{ title: t("profile.my_bookings") }}
      />
      <Stack.Screen
        name="wishlist"
        options={{ title: t("profile.wishlist") }}
      />
      <Stack.Screen
        name="settings"
        options={{ title: t("profile.settings") }}
      />
    </Stack>
  );
}
