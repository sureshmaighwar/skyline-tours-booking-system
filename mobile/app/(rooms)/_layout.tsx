/**
 * Rooms stack layout: back button, room detail header.
 */
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

export default function RoomsLayout() {
  const { t } = useTranslation();
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTitle: t("rooms.title"),
        headerBackTitle: t("common.back"),
      }}
    />
  );
}
