/**
 * Bookings tab: empty state with CTA to My Bookings or Browse Rooms.
 * Animated, polished UI with working buttons and clear hierarchy.
 */
import React from "react";

import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Header } from "@/components/layout/Header";
import {
  FadeInView,
  SlideUpViewDelayed,
  FadeInViewDelayed,
} from "@/components/ui/Animated";
import { Button } from "@/components/ui/Button";
import { colors, spacing } from "@/components/ui/theme";
import { useAuthStore } from "@/store/authStore";

export default function BookingsScreen() {
  const token = useAuthStore((s) => s.token);
  const router = useRouter();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isNarrow = width < 380;

  const handleMyBookings = () => router.push("/(account)/bookings");
  const handleBrowseRooms = () => router.push("/(tabs)/rooms");
  const handleSignIn = () => router.push("/(auth)/login");

  if (!token) {
    return (
      <View style={styles.page}>
        <Header title={t("nav.bookings")} />
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <FadeInView style={styles.guestCard}>
            <View style={styles.guestIconCircle}>
              <MaterialCommunityIcons
                name="calendar-lock"
                size={56}
                color={colors.primary}
              />
            </View>
            <Text style={styles.guestTitle}>{t("bookings.sign_in_to_view")}</Text>
            <Text style={styles.guestSubtitle}>{t("auth.sign_in_subtitle")}</Text>
            <View style={styles.guestActions}>
              <Button
                title={t("auth.sign_in")}
                onPress={handleSignIn}
                variant="primary"
                size="lg"
                style={styles.fullWidthButton}
              />
              <Button
                title={t("home.browse_rooms")}
                variant="outline"
                size="lg"
                onPress={handleBrowseRooms}
                style={styles.fullWidthButtonOutline}
              />
            </View>
          </FadeInView>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <Header title={t("nav.bookings")} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <SlideUpViewDelayed delayMs={0}>
          <Text style={styles.sectionTitle}>{t("bookings.upcoming")}</Text>
        </SlideUpViewDelayed>

        <SlideUpViewDelayed delayMs={80} style={styles.emptyCard}>
          <View style={styles.emptyIconWrap}>
            <MaterialCommunityIcons
              name="calendar-blank-outline"
              size={isNarrow ? 56 : 64}
              color={colors.primaryLight}
            />
          </View>
          <FadeInViewDelayed delayMs={160}>
            <Text style={styles.emptyTitle}>{t("bookings.no_bookings")}</Text>
          </FadeInViewDelayed>
          <FadeInViewDelayed delayMs={220}>
            <Text style={styles.emptySubtitle}>
              {t("bookings.no_bookings_subtitle")}
            </Text>
          </FadeInViewDelayed>
          <View style={styles.emptyActions}>
            <FadeInViewDelayed delayMs={300}>
              <Button
                title={t("profile.my_bookings")}
                variant="outline"
                size="lg"
                onPress={handleMyBookings}
                style={styles.fullWidthButton}
              />
            </FadeInViewDelayed>
            <FadeInViewDelayed delayMs={360}>
              <Button
                title={t("home.browse_rooms")}
                variant="primary"
                size="lg"
                onPress={handleBrowseRooms}
                style={styles.fullWidthButtonPrimary}
              />
            </FadeInViewDelayed>
          </View>
        </SlideUpViewDelayed>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.gray50 ?? "#f8fafc",
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: spacing[5] ?? 20,
    paddingTop: spacing[6] ?? 24,
    paddingBottom: spacing[10] ?? 40,
    maxWidth: 480,
    width: "100%",
    alignSelf: "center",
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.gray900 ?? "#111827",
    marginBottom: spacing[5] ?? 20,
    letterSpacing: -0.5,
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: 24,
    paddingVertical: spacing[8] ?? 32,
    paddingHorizontal: spacing[6] ?? 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border ?? "#e5e7eb",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 4px 24px rgba(30, 64, 175, 0.08)" }
      : { elevation: 2, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 }),
  },
  emptyIconWrap: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: (colors.primaryLight ?? "#3b82f6") + "18",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing[6] ?? 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.gray900 ?? "#111827",
    marginBottom: spacing[2] ?? 8,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 15,
    color: colors.gray500 ?? "#6b7280",
    textAlign: "center",
    marginBottom: spacing[8] ?? 32,
    paddingHorizontal: spacing[4] ?? 16,
    lineHeight: 22,
  },
  emptyActions: {
    width: "100%",
    gap: spacing[3] ?? 12,
  },
  fullWidthButton: {
    width: "100%",
    minHeight: 52,
    marginBottom: spacing[3] ?? 12,
  },
  fullWidthButtonOutline: {
    width: "100%",
    minHeight: 52,
  },
  fullWidthButtonPrimary: {
    width: "100%",
    minHeight: 52,
  },
  guestCard: {
    flex: 1,
    minHeight: 340,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing[6] ?? 24,
    marginTop: spacing[8] ?? 32,
    backgroundColor: colors.white,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border ?? "#e2e8f0",
    paddingVertical: spacing[10] ?? 40,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 4px 24px rgba(30, 64, 175, 0.08)" }
      : { elevation: 2, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 }),
  },
  guestIconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: (colors.primary ?? "#1e40af") + "12",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing[6] ?? 24,
  },
  guestTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.gray900 ?? "#111827",
    marginBottom: spacing[2] ?? 8,
    textAlign: "center",
  },
  guestSubtitle: {
    fontSize: 16,
    color: colors.gray500 ?? "#6b7280",
    textAlign: "center",
    marginBottom: spacing[8] ?? 32,
    paddingHorizontal: spacing[4] ?? 16,
    lineHeight: 24,
  },
  guestActions: {
    width: "100%",
    maxWidth: 320,
    gap: spacing[3] ?? 12,
  },
});
