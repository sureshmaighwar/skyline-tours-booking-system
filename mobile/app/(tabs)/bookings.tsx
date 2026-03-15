import React from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Header } from "@/components/layout/Header";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useAuthStore } from "@/store/authStore";
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

export default function BookingsScreen() {
  const token = useAuthStore((s) => s.token);
  const router = useRouter();
  const { t } = useTranslation();

  if (!token) {
    return (
      <View style={bookingStyles.page}>
        <Header title={t("nav.bookings")} />
        <View style={bookingStyles.guestCard}>
          <View style={bookingStyles.guestIconWrap}>
            <MaterialCommunityIcons name="calendar-lock" size={72} color="#1e40af" />
          </View>
          <Text style={bookingStyles.guestTitle}>{t("bookings.sign_in_to_view")}</Text>
          <Text style={bookingStyles.guestSubtitle}>{t("auth.sign_in_subtitle")}</Text>
          <View style={bookingStyles.guestActions}>
            <Button
              title={t("auth.sign_in")}
              onPress={() => router.push("/(auth)/login")}
              variant="primary"
              size="lg"
              style={bookingStyles.guestBtn}
            />
            <Button
              title={t("home.browse_rooms")}
              variant="outline"
              size="lg"
              onPress={() => router.push("/(tabs)/rooms")}
              style={bookingStyles.guestBtnOutline}
            />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-gray-50">
      <Header title={t("nav.bookings")} />
      <ScrollView className="flex-1 px-4 pt-6">
        <Text className="text-xl font-bold text-gray-900 mb-4">{t("bookings.upcoming")}</Text>

        <Card className="p-6 items-center mb-8">
          <MaterialCommunityIcons name="bed-empty" size={48} color="#d1d5db" className="mb-4" />
          <Text className="text-lg font-semibold text-gray-900 mb-2">{t("bookings.no_bookings")}</Text>
          <Text className="text-gray-500 text-center mb-6">
            {t("bookings.no_bookings_subtitle")}
          </Text>
          <Button
            title={t("profile.my_bookings")}
            variant="outline"
            onPress={() => router.push("/(account)/bookings")}
            className="mb-3"
          />
          <Button
            title={t("home.browse_rooms")}
            variant="primary"
            onPress={() => router.push("/(tabs)/rooms")}
          />
        </Card>
      </ScrollView>
    </View>
  );
}

const bookingStyles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f8fafc" },
  guestCard: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    marginHorizontal: 20,
    marginTop: 24,
    backgroundColor: "#fff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingVertical: 40,
  },
  guestIconWrap: { marginBottom: 20 },
  guestTitle: { fontSize: 22, fontWeight: "700", color: "#111827", marginBottom: 8, textAlign: "center" },
  guestSubtitle: { fontSize: 16, color: "#6b7280", textAlign: "center", marginBottom: 28, paddingHorizontal: 16 },
  guestActions: { width: "100%", maxWidth: 320 },
  guestBtn: { width: "100%", marginBottom: 12, minHeight: 52 },
  guestBtnOutline: { width: "100%", minHeight: 52 },
  cardBtnOutline: { width: "100%", marginBottom: 12, minHeight: 52 },
  cardBtnPrimary: { width: "100%", minHeight: 52 },
});
