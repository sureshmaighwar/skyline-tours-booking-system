/**
 * Admin dashboard header: Stayline logo (→ admin home), LanguageSwitcher, notification bell, profile menu.
 */
import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  I18nManager,
  Modal,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuthStore } from "@/store/authStore";
import { LanguageSwitcher } from "@/components/ui";
import { clearTokens } from "@/services/auth.service";
import { clearRoomsFilters } from "@/store/roomsStore";
import { colors } from "@/components/ui/theme";

const HEADER_HEIGHT = 56;

export function AdminHeader() {
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [menuOpen, setMenuOpen] = useState(false);
  const isRTL = I18nManager.isRTL;

  const handleLogoPress = useCallback(() => {
    router.replace("/(admin)");
  }, [router]);

  const handleLogout = useCallback(async () => {
    setMenuOpen(false);
    await clearTokens();
    clearRoomsFilters();
    logout();
    router.replace("/(tabs)");
  }, [logout, router]);

  const openProfile = useCallback(() => {
    setMenuOpen(false);
    router.replace("/(tabs)/profile");
  }, [router]);

  const openNotifications = useCallback(() => {
    Alert.alert(
      t("notifications.title", { defaultValue: "Notifications" }),
      t("notifications.empty", { defaultValue: "No new notifications." })
    );
  }, [t]);

  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(" ") || user?.email || "Admin";
  const paddingTop = Platform.OS === "ios" ? Math.min(insets.top, 12) : 8;

  return (
    <View style={[styles.header, { paddingTop }]}>
      <Pressable onPress={handleLogoPress} style={styles.logoWrap} hitSlop={8}>
        <MaterialCommunityIcons name="view-dashboard" size={24} color={colors.primary} />
        <Text style={styles.logoText}>{t("admin.header_title", { defaultValue: "Stayline Admin" })}</Text>
      </Pressable>

      <View style={[styles.right, isRTL && styles.rightRTL]}>
        <View style={styles.langWrap}>
          <LanguageSwitcher />
        </View>
        <Pressable style={styles.iconBtn} onPress={openNotifications} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel={t("notifications.title", { defaultValue: "Notifications" })}>
          <MaterialCommunityIcons name="bell-outline" size={22} color={colors.gray700} />
          <View style={styles.badge} />
        </Pressable>
        <Pressable
          style={styles.profileBtn}
          onPress={() => setMenuOpen(true)}
          hitSlop={8}
        >
          <MaterialCommunityIcons name="account-circle-outline" size={28} color={colors.primary} />
        </Pressable>
      </View>

      <Modal visible={menuOpen} transparent animationType="fade">
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={[styles.menuCard, isRTL && styles.menuCardRTL]} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.menuName} numberOfLines={1}>{displayName}</Text>
            <Text style={styles.menuEmail} numberOfLines={1}>{user?.email}</Text>
            <Pressable style={styles.menuItem} onPress={openProfile}>
              <MaterialCommunityIcons name="account-outline" size={20} color={colors.gray700} />
              <Text style={styles.menuItemText}>{t("profile.title")}</Text>
            </Pressable>
            <Pressable style={styles.menuItem} onPress={handleLogout}>
              <MaterialCommunityIcons name="logout" size={20} color={colors.error} />
              <Text style={[styles.menuItemText, { color: colors.error }]}>{t("auth.logout")}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: HEADER_HEIGHT,
    paddingHorizontal: 16,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray100,
  },
  logoWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  logoText: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.primary,
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rightRTL: { flexDirection: "row-reverse" },
  langWrap: { minWidth: 48 },
  iconBtn: { position: "relative" },
  badge: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.error,
  },
  profileBtn: {},
  menuBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
    paddingTop: 56,
    paddingRight: 16,
  },
  menuCardRTL: { alignItems: "flex-start", paddingRight: 0, paddingLeft: 16 },
  menuCard: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 16,
    minWidth: 220,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  menuName: { fontSize: 16, fontWeight: "700", color: colors.gray900 },
  menuEmail: { fontSize: 12, color: colors.gray500, marginTop: 2 },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.gray100,
  },
  menuItemText: { fontSize: 15, color: colors.gray800 },
});
