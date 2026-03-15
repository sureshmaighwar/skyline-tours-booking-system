/**
 * Profile tab: My Profile hub. Avatar, name, email, verification badges,
 * links to Edit profile, My Bookings, Wishlist, Settings, Change password, Logout.
 * RTL support, i18n.
 */
import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  I18nManager,
  StyleSheet,
  Platform,
} from "react-native";
import { Header } from "@/components/layout/Header";
import { Button, Avatar, ConfirmDialog, FadeInViewDelayed } from "@/components/ui";
import { useAuthStore } from "@/store/authStore";
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { clearTokens } from "@/services/auth.service";
import { clearRoomsFilters } from "@/store/roomsStore";
import { useTranslation } from "react-i18next";

export default function ProfileScreen() {
  const { user, token, logout } = useAuthStore();
  const router = useRouter();
  const { t } = useTranslation();
  const [logoutDialogVisible, setLogoutDialogVisible] = useState(false);

  if (!token) {
    return (
      <View style={profileStyles.page}>
        <Header title={t("profile.title")} />
        <View style={profileStyles.guestCard}>
          <View style={profileStyles.guestIconWrap}>
            <MaterialCommunityIcons name="account-circle-outline" size={72} color="#1e40af" />
          </View>
          <Text style={profileStyles.guestTitle}>{t("auth.welcome_back")}</Text>
          <Text style={profileStyles.guestSubtitle}>{t("auth.sign_in_subtitle")}</Text>
          <View style={profileStyles.guestActions}>
            <Button
              title={t("auth.sign_in")}
              onPress={() => router.push("/(auth)/login")}
              className="w-full mb-3"
            />
            <Button
              title={t("auth.create_account")}
              variant="outline"
              onPress={() => router.push("/(auth)/register")}
              className="w-full"
            />
          </View>
        </View>
      </View>
    );
  }

  const displayName =
    (user as any)?.name ??
    ([((user as any)?.first_name as string) ?? "", ((user as any)?.last_name as string) ?? ""]
      .filter(Boolean)
      .join(" ") ||
      user?.email?.split("@")[0] ||
      "—");

  const performLogout = async () => {
    setLogoutDialogVisible(false);
    await clearTokens();
    clearRoomsFilters();
    logout();
    router.replace("/(tabs)");
  };

  const handleLogout = () => {
    setLogoutDialogVisible(true);
  };

  const isRTL = I18nManager.isRTL;
  const rowClass = isRTL ? "flex-row-reverse" : "flex-row";
  const isAdmin =
    (user as any)?.is_staff === true ||
    ["super_admin", "manager", "receptionist"].includes((user as any)?.role ?? "");

  return (
    <View style={profileStyles.container}>
      <Header title={t("profile.title")} />
      <ScrollView
        style={profileStyles.scrollView}
        contentContainerStyle={profileStyles.scrollContent}
        showsVerticalScrollIndicator={true}
      >
        <FadeInViewDelayed delayMs={0}>
          <View className="bg-primary px-6 pt-8 pb-10 items-center rounded-b-2xl">
            <Avatar
            name={displayName}
            size="xl"
            source={(user as any)?.avatar ? { uri: (user as any).avatar } : undefined}
          />
          <Text className="text-2xl font-bold text-white mt-4 mb-1">
            {displayName}
          </Text>
          <Text className="text-blue-200">{user?.email}</Text>
          <View className="flex-row flex-wrap justify-center gap-3 mt-3">
            <View className="flex-row items-center bg-white/20 rounded-full px-3 py-1">
              <MaterialCommunityIcons name="check-circle" size={16} color="#fff" />
              <Text className="text-white text-xs ml-1">
                {t("profile.email_verified")}
              </Text>
            </View>
            {(user as any)?.phone_verified !== false && (
              <View className="flex-row items-center bg-white/20 rounded-full px-3 py-1">
                <MaterialCommunityIcons name="phone-check" size={16} color="#fff" />
                <Text className="text-white text-xs ml-1">
                  {t("profile.phone_verified")}
                </Text>
              </View>
            )}
          </View>
          </View>
        </FadeInViewDelayed>

        <FadeInViewDelayed delayMs={80}>
          <View className="px-4 -mt-4">
            <View className="bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden">
            <Pressable
              className={`p-4 border-b border-gray-100 ${rowClass} items-center`}
              hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
              style={({ pressed }) => [{ minHeight: 48, opacity: pressed ? 0.85 : 1 }]}
              onPress={() => router.push("/(account)/profile")}
              accessibilityRole="button"
              accessibilityLabel={t("profile.edit_profile")}
            >
              <MaterialCommunityIcons
                name="account-edit-outline"
                size={24}
                color="#1e40af"
                style={isRTL ? { marginLeft: 12 } : { marginRight: 12 }}
              />
              <Text className="flex-1 text-base font-semibold text-gray-900 text-left">
                {t("profile.edit_profile")}
              </Text>
              <MaterialCommunityIcons name="chevron-right" size={24} color="#9ca3af" />
            </Pressable>
            <Pressable
              className={`p-4 border-b border-gray-100 ${rowClass} items-center`}
              hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
              style={({ pressed }) => [{ minHeight: 48, opacity: pressed ? 0.85 : 1 }]}
              onPress={() => router.push("/(account)/bookings")}
              accessibilityRole="button"
              accessibilityLabel={t("profile.my_bookings")}
            >
              <MaterialCommunityIcons
                name="calendar-check-outline"
                size={24}
                color="#1e40af"
                style={isRTL ? { marginLeft: 12 } : { marginRight: 12 }}
              />
              <Text className="flex-1 text-base font-semibold text-gray-900 text-left">
                {t("profile.my_bookings")}
              </Text>
              <MaterialCommunityIcons name="chevron-right" size={24} color="#9ca3af" />
            </Pressable>
            <Pressable
              className={`p-4 border-b border-gray-100 ${rowClass} items-center`}
              hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
              style={({ pressed }) => [{ minHeight: 48, opacity: pressed ? 0.85 : 1 }]}
              onPress={() => router.push("/(account)/wishlist")}
              accessibilityRole="button"
              accessibilityLabel={t("profile.wishlist")}
            >
              <MaterialCommunityIcons
                name="heart-outline"
                size={24}
                color="#1e40af"
                style={isRTL ? { marginLeft: 12 } : { marginRight: 12 }}
              />
              <Text className="flex-1 text-base font-semibold text-gray-900 text-left">
                {t("profile.wishlist")}
              </Text>
              <MaterialCommunityIcons name="chevron-right" size={24} color="#9ca3af" />
            </Pressable>
            <Pressable
              className={`p-4 border-b border-gray-100 ${rowClass} items-center`}
              hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
              style={({ pressed }) => [{ minHeight: 48, opacity: pressed ? 0.85 : 1 }]}
              onPress={() => router.push("/(account)/settings")}
              accessibilityRole="button"
              accessibilityLabel={t("profile.settings")}
            >
              <MaterialCommunityIcons
                name="cog-outline"
                size={24}
                color="#1e40af"
                style={isRTL ? { marginLeft: 12 } : { marginRight: 12 }}
              />
              <Text className="flex-1 text-base font-semibold text-gray-900 text-left">
                {t("profile.settings")}
              </Text>
              <MaterialCommunityIcons name="chevron-right" size={24} color="#9ca3af" />
            </Pressable>
            {isAdmin && (
              <Pressable
                className={`p-4 border-b border-gray-100 ${rowClass} items-center`}
                hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
                style={({ pressed }) => [{ minHeight: 48, opacity: pressed ? 0.85 : 1 }]}
                onPress={() => router.push("/(admin)")}
                accessibilityRole="button"
                accessibilityLabel={t("admin.dashboard")}
              >
                <MaterialCommunityIcons
                  name="view-dashboard-outline"
                  size={24}
                  color="#1e40af"
                  style={isRTL ? { marginLeft: 12 } : { marginRight: 12 }}
                />
                <Text className="flex-1 text-base font-semibold text-gray-900 text-left">
                  {t("admin.dashboard")}
                </Text>
                <MaterialCommunityIcons name="chevron-right" size={24} color="#9ca3af" />
              </Pressable>
            )}
            <Pressable
              className={`p-4 ${rowClass} items-center`}
              hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
              style={({ pressed }) => [{ minHeight: 48, opacity: pressed ? 0.85 : 1 }]}
              onPress={() => router.push("/(auth)/forgot-password")}
              accessibilityRole="button"
              accessibilityLabel={t("profile.change_password")}
            >
              <MaterialCommunityIcons
                name="lock-reset"
                size={24}
                color="#1e40af"
                style={isRTL ? { marginLeft: 12 } : { marginRight: 12 }}
              />
              <Text className="flex-1 text-base font-semibold text-gray-900 text-left">
                {t("profile.change_password")}
              </Text>
              <MaterialCommunityIcons name="chevron-right" size={24} color="#9ca3af" />
            </Pressable>
            </View>

          <Button
            title={t("auth.logout")}
            variant="danger"
            size="lg"
            style={profileStyles.logoutBtn}
            onPress={handleLogout}
          />
          </View>
        </FadeInViewDelayed>
      </ScrollView>
      <ConfirmDialog
        visible={logoutDialogVisible}
        title={t("auth.logout")}
        message={t("profile.logout_confirm") || "Are you sure you want to log out?"}
        confirmLabel={t("auth.logout")}
        cancelLabel={t("common.cancel")}
        onConfirm={performLogout}
        onCancel={() => setLogoutDialogVisible(false)}
        variant="danger"
      />
    </View>
  );
}

const profileStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f3f4f6" },
  scrollView: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: 32 },
  page: { flex: 1, backgroundColor: "#f9fafb" },
  logoutBtn: { marginTop: 24, minHeight: 52 },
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
    borderColor: "#e5e7eb",
    paddingVertical: 40,
  },
  guestIconWrap: { marginBottom: 20 },
  guestTitle: { fontSize: 22, fontWeight: "700", color: "#111827", marginBottom: 8, textAlign: "center" },
  guestSubtitle: { fontSize: 16, color: "#6b7280", textAlign: "center", marginBottom: 28, paddingHorizontal: 16 },
  guestActions: { width: "100%", maxWidth: 320 },
});
