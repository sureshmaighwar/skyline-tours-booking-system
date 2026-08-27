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
  Image,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LanguageSwitcher, MessageDialog } from "@/components/ui";
import { colors } from "@/components/ui/theme";
import { brandLogoHorizontal } from "@/constants/brandAssets";
import { AdminNavDrawer } from "@/components/layout/AdminNavDrawer";
import { getAuthenticatedHomeRoute } from "@/config/dashboard.config";
import { clearTokens } from "@/services/auth.service";
import { useAuthStore } from "@/store/authStore";
import { clearRoomsFilters } from "@/store/roomsStore";
import { edgePaddingX } from "@/styles/responsive";

const HEADER_HEIGHT = 56;
const HEADER_HEIGHT_COMPACT = 52;

export function AdminHeader() {
  const router = useRouter();
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  const compact = windowWidth < 400;
  const padH = edgePaddingX(windowWidth);
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [adminNavOpen, setAdminNavOpen] = useState(false);
  const isRTL = I18nManager.isRTL;
  const showAdminNavMenu = windowWidth < 560;

  const handleLogoPress = useCallback(() => {
    const u = useAuthStore.getState().user;
    router.replace((getAuthenticatedHomeRoute(u) as `${string}`) as any);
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
    setNotificationsOpen(true);
  }, []);

  const displayName =
    [user?.firstname ?? user?.first_name, user?.lastname ?? user?.last_name].filter(Boolean).join(" ") ||
    user?.email ||
    "Admin";
  const paddingTop = Platform.OS === "ios" ? Math.min(insets.top, 12) : 8;

  const headerH = compact ? HEADER_HEIGHT_COMPACT : HEADER_HEIGHT;

  return (
    <View style={[styles.header, { paddingTop, paddingHorizontal: padH, minHeight: headerH }]}>
      <View style={[styles.leftCluster, isRTL && styles.leftClusterRTL]}>
        {showAdminNavMenu ? (
          <Pressable
            onPress={() => setAdminNavOpen(true)}
            style={styles.navMenuBtn}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("common.open_menu")}
          >
            <MaterialCommunityIcons name="menu" size={26} color={colors.primary} />
          </Pressable>
        ) : null}
        <Pressable
          onPress={handleLogoPress}
          style={styles.logoWrap}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t("common.stayline_logo", { defaultValue: "Stayline home" })}
        >
          <View style={[styles.logoCard, compact && styles.logoCardCompact, showAdminNavMenu && styles.logoCardWithMenu]}>
            <Image
              source={brandLogoHorizontal}
              style={
                showAdminNavMenu
                  ? styles.logoImageWithMenu
                  : compact
                    ? styles.logoImageCompact
                    : styles.logoImage
              }
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
          </View>
        </Pressable>
      </View>

      <View style={[styles.right, compact && styles.rightCompact, isRTL && styles.rightRTL]}>
        <View style={[styles.langWrap, compact && styles.langWrapCompact]}>
          <LanguageSwitcher />
        </View>
        <Pressable
          style={styles.iconBtn}
          onPress={openNotifications}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={t("notifications.title", { defaultValue: "Notifications" })}
        >
          <MaterialCommunityIcons name="bell-outline" size={compact ? 20 : 22} color={colors.gray700} />
          <View style={styles.badge} />
        </Pressable>
        <Pressable style={styles.profileBtn} onPress={() => setMenuOpen(true)} hitSlop={8}>
          <MaterialCommunityIcons name="account-circle-outline" size={compact ? 26 : 28} color={colors.primary} />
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

      <MessageDialog
        visible={notificationsOpen}
        title={t("notifications.title", { defaultValue: "Notifications" })}
        message={t("notifications.empty", { defaultValue: "No new notifications." })}
        variant="info"
        onDismiss={() => setNotificationsOpen(false)}
      />

      <AdminNavDrawer visible={adminNavOpen} onClose={() => setAdminNavOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray100,
  },
  leftCluster: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 1,
    minWidth: 0,
  },
  leftClusterRTL: { flexDirection: "row-reverse" },
  navMenuBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  logoWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  logoCard: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxHeight: HEADER_HEIGHT - 8,
    flexShrink: 0,
    justifyContent: "center",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 3px 12px rgba(0,0,0,0.08)" }
      : { elevation: 2, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 5 }),
  },
  logoCardCompact: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxHeight: HEADER_HEIGHT_COMPACT - 6,
  },
  logoCardWithMenu: {
    paddingHorizontal: 6,
    maxWidth: 140,
  },
  /** Horizontal Stayline mark — `resizeMode: contain` keeps aspect ratio */
  logoImage: { width: 188, height: 44, flexShrink: 0 },
  logoImageCompact: { width: 132, height: 34, flexShrink: 0 },
  logoImageWithMenu: { width: 120, height: 30, flexShrink: 0 },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rightRTL: { flexDirection: "row-reverse" },
  rightCompact: { gap: 6 },
  langWrap: { minWidth: 48 },
  langWrapCompact: { minWidth: 40, maxWidth: 72 },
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
    ...(Platform.OS === "web"
      ? { boxShadow: "0 4px 12px rgba(0,0,0,0.15)" }
      : {
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.15,
          shadowRadius: 12,
          elevation: 8,
        }),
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
