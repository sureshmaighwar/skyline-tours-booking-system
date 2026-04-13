/**
 * Mobile navigation drawer: slide-in from right, 280px width, overlay, nav links, auth, language.
 */
import React, { useEffect, useState } from "react";

import {
  View,
  Text,
  Pressable,
  Modal,
  StyleSheet,
  I18nManager,
  Platform,
  ScrollView,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter, usePathname } from "expo-router";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";

import { LanguageSwitcher } from "@/components/ui";
import { useTranslation } from "@/hooks/useTranslation";
import type { AuthState } from "@/shared";
import { useAuthStore } from "@/store/authStore";

const DRAWER_WIDTH = 280;
const ANIM_DURATION = 250;

export interface MobileNavDrawerProps {
  visible: boolean;
  onClose: () => void;
}

const NAV_ITEMS: { path: string; labelKey: string; icon: string }[] = [
  { path: "/(tabs)", labelKey: "nav.home", icon: "home-outline" },
  { path: "/(tabs)/rooms", labelKey: "nav.rooms", icon: "bed-outline" },
  { path: "/(tabs)/about", labelKey: "nav.about", icon: "information-outline" },
  { path: "/(tabs)/contact", labelKey: "nav.contact", icon: "email-outline" },
  { path: "/(tabs)/bookings", labelKey: "nav.bookings", icon: "calendar-check-outline" },
  { path: "/(tabs)/profile", labelKey: "nav.profile", icon: "account-outline" },
];

function isPathActive(pathname: string, itemPath: string): boolean {
  if (itemPath === "/(tabs)") return pathname === "/(tabs)" || pathname === "/";
  return pathname.startsWith(itemPath);
}

export function MobileNavDrawer({ visible, onClose }: MobileNavDrawerProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const token = useAuthStore((s: AuthState) => s.token);
  const isRTL = I18nManager.isRTL;
  const [showModal, setShowModal] = useState(visible);
  const translateX = useSharedValue(isRTL ? -DRAWER_WIDTH : DRAWER_WIDTH);
  const overlayOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setShowModal(true);
      translateX.value = withTiming(0, { duration: ANIM_DURATION });
      overlayOpacity.value = withTiming(1, { duration: ANIM_DURATION });
    } else {
      translateX.value = withTiming(isRTL ? -DRAWER_WIDTH : DRAWER_WIDTH, { duration: ANIM_DURATION });
      overlayOpacity.value = withTiming(0, { duration: ANIM_DURATION });
      const t = setTimeout(() => setShowModal(false), ANIM_DURATION + 50);
      return () => clearTimeout(t);
    }
  }, [visible, isRTL]);

  const drawerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const handleNav = (path: string) => {
    onClose();
    setTimeout(() => {
      if (path === "/(tabs)") router.replace("/(tabs)");
      else router.push(path as any);
    }, 100);
  };

  const handleSignIn = () => {
    onClose();
    setTimeout(() => router.push("/(auth)/login"), 100);
  };

  const handleSignUp = () => {
    onClose();
    setTimeout(() => router.push("/(auth)/register"), 100);
  };

  const handleProfile = () => {
    onClose();
    setTimeout(() => router.push("/(tabs)/profile"), 100);
  };

  if (!showModal) return null;

  return (
    <Modal
      visible={showModal}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.modal}>
        <Animated.View style={[styles.overlay, overlayStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("common.close")} />
        </Animated.View>
        <Animated.View style={[styles.drawer, isRTL && styles.drawerRTL, drawerStyle]}>
          <View style={[styles.header, isRTL && styles.headerRTL]}>
            <Text style={styles.drawerTitle}>{t("nav.menu")}</Text>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
            >
              <MaterialCommunityIcons name="close" size={28} color="#374151" />
            </Pressable>
          </View>
          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
            {NAV_ITEMS.map((item) => {
              const active = isPathActive(pathname || "", item.path);
              return (
                <Pressable
                  key={item.path}
                  onPress={() => handleNav(item.path)}
                  style={({ pressed }) => [
                    styles.navRow,
                    isRTL && styles.navRowRTL,
                    active && styles.navRowActive,
                    pressed && styles.navRowPressed,
                  ]}
                  accessibilityRole="link"
                  accessibilityState={{ selected: active }}
                >
                  <MaterialCommunityIcons
                    name={item.icon as any}
                    size={24}
                    color={active ? "#1e40af" : "#6b7280"}
                    style={isRTL ? { marginLeft: 12 } : { marginRight: 12 }}
                  />
                  <Text style={[styles.navLabel, active && styles.navLabelActive]}>{t(item.labelKey)}</Text>
                </Pressable>
              );
            })}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t("nav.language")}</Text>
              <View style={styles.langWrap}>
                <LanguageSwitcher />
              </View>
            </View>
            <View style={styles.actions}>
              {token ? (
                <Pressable
                  onPress={handleProfile}
                  style={({ pressed }) => [styles.primaryBtn, pressed && styles.primaryBtnPressed]}
                >
                  <MaterialCommunityIcons name="account-circle" size={22} color="#fff" style={isRTL ? { marginLeft: 8 } : { marginRight: 8 }} />
                  <Text style={styles.primaryBtnText}>{t("nav.profile")}</Text>
                </Pressable>
              ) : (
                <>
                  <Pressable
                    onPress={handleSignIn}
                    style={({ pressed }) => [styles.outlineBtn, pressed && styles.outlineBtnPressed]}
                  >
                    <Text style={styles.outlineBtnText}>{t("nav.sign_in")}</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleSignUp}
                    style={({ pressed }) => [styles.primaryBtn, pressed && styles.primaryBtnPressed]}
                  >
                    <Text style={styles.primaryBtnText}>{t("nav.sign_up")}</Text>
                  </Pressable>
                </>
              )}
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modal: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  drawer: {
    width: DRAWER_WIDTH,
    height: "100%",
    backgroundColor: "#fff",
    ...(Platform.OS === "web"
      ? { boxShadow: "-4px 0 24px rgba(0,0,0,0.12)" }
      : { elevation: 24, shadowColor: "#000", shadowOffset: { width: -4, height: 0 }, shadowOpacity: 0.12, shadowRadius: 24 }),
  },
  drawerRTL: {
    alignSelf: "flex-start",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 56 : 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  headerRTL: { flexDirection: "row-reverse" },
  drawerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e40af",
  },
  closeBtn: { padding: 8 },
  scroll: { flex: 1, paddingVertical: 8 },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 20,
    minHeight: 52,
  },
  navRowRTL: { flexDirection: "row-reverse" },
  navRowActive: { backgroundColor: "rgba(30, 64, 175, 0.08)" },
  navRowPressed: { backgroundColor: "#f3f4f6" },
  navLabel: { fontSize: 16, color: "#374151", fontWeight: "500" },
  navLabelActive: { color: "#1e40af", fontWeight: "600" },
  section: { paddingHorizontal: 20, paddingVertical: 16, borderTopWidth: 1, borderTopColor: "#f3f4f6" },
  sectionTitle: { fontSize: 12, fontWeight: "600", color: "#6b7280", marginBottom: 10, textTransform: "uppercase" },
  langWrap: { flexDirection: "row" },
  actions: { padding: 20, gap: 12 },
  outlineBtn: {
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#1e40af",
    alignItems: "center",
  },
  outlineBtnPressed: { backgroundColor: "rgba(30, 64, 175, 0.08)" },
  outlineBtnText: { fontSize: 16, fontWeight: "600", color: "#1e40af" },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: "#1e40af",
  },
  primaryBtnPressed: { opacity: 0.9 },
  primaryBtnText: { fontSize: 16, fontWeight: "600", color: "#fff" },
});
