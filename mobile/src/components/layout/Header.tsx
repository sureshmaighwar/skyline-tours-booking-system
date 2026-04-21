/**
 * Professional navigation header: sticky, Stayline logo, nav links (desktop), language, currency, auth.
 * Mobile: hamburger opens MobileNavDrawer. Supports showBack and title for backward compatibility.
 */
import React, { useState, useCallback } from "react";

import {
  View,
  Text,
  Pressable,
  Image,
  useWindowDimensions,
  StyleSheet,
  Platform,
  I18nManager,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter, usePathname, useSegments } from "expo-router";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LanguageSwitcher } from "@/components/ui";
import { brandLogoHorizontal, brandLogoHorizontalCompact } from "@/constants/brandAssets";
import { useTranslation } from "@/hooks/useTranslation";
import type { AuthState } from "@/shared";
import { useAuthStore } from "@/store/authStore";
import { currencyCode } from "@/utils/currency";

import { MobileNavDrawer } from "./MobileNavDrawer";
import { MAIN_NAV_ITEMS, isNavItemActive } from "./navConfig";

const HEADER_HEIGHT_DESKTOP = 80;
const HEADER_HEIGHT_MOBILE = 60;
const TOUCH_MIN = 44;
const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

export interface HeaderProps {
  title?: string;
  showBack?: boolean;
  className?: string;
}

export function Header({ title, showBack = false }: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const segments = useSegments() as string[];
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { t } = useTranslation();
  const token = useAuthStore((s: AuthState) => s.token);
  const isRTL = I18nManager.isRTL;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const logoScale = useSharedValue(1);

  const isDesktop = width >= 768;
  const headerHeight = isDesktop ? HEADER_HEIGHT_DESKTOP : HEADER_HEIGHT_MOBILE;
  const paddingTop = Platform.OS === "ios" ? insets.top : 12;
  const mobileLogoSource = width < 400 ? brandLogoHorizontalCompact : brandLogoHorizontal;
  const mobileLogoW = Math.min(200, Math.max(96, width - 140));
  const mobileLogoH = Math.round(mobileLogoW * (32 / 160));

  const navLinks = MAIN_NAV_ITEMS.filter((item) => !item.authOnly || token);

  const handleBack = useCallback(() => {
    try {
      if (router.canGoBack()) router.back();
      else router.replace("/(tabs)");
    } catch {
      router.replace("/(tabs)");
    }
  }, [router]);

  const handleLogoPressIn = useCallback(() => {
    logoScale.value = withTiming(0.96, { duration: 80 });
  }, [logoScale]);
  const handleLogoPressOut = useCallback(() => {
    logoScale.value = withTiming(1, { duration: 150 });
  }, [logoScale]);
  const handleLogoPress = useCallback(() => {
    if (showBack) return;
    router.replace("/(tabs)");
  }, [router, showBack]);

  const logoAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.value }],
  }));

  const navTo = useCallback(
    (path: string) => {
      if (path === "/(tabs)") router.replace("/(tabs)");
      else router.push(path as any);
    },
    [router]
  );

  return (
    <>
      <View
        style={[
          styles.wrap,
          {
            height: headerHeight + paddingTop,
          },
        ]}
      >
        <View style={[styles.inner, { paddingTop }]}>
          {/* Left: Back button or Logo */}
          <View style={[styles.left, isRTL && styles.leftRTL]}>
            {showBack ? (
              <Pressable
                onPress={handleBack}
                hitSlop={HIT_SLOP}
                style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
                accessibilityRole="button"
                accessibilityLabel={t("common.back")}
              >
                <MaterialCommunityIcons
                  name={isRTL ? "arrow-right" : "arrow-left"}
                  size={24}
                  color="#1e40af"
                />
              </Pressable>
            ) : isDesktop ? (
              <Animated.View style={logoAnimatedStyle}>
                <Pressable
                  onPress={handleLogoPress}
                  onPressIn={handleLogoPressIn}
                  onPressOut={handleLogoPressOut}
                  style={({ pressed }) => [styles.logoBtn, pressed && styles.logoBtnPressed]}
                  accessibilityRole="link"
                  accessibilityLabel={t("nav.home")}
                >
                  <View style={styles.logoRow}>
                    <View style={styles.logoCard}>
                      <Image source={brandLogoHorizontal} style={styles.logoImage} resizeMode="contain" />
                    </View>
                  </View>
                </Pressable>
              </Animated.View>
            ) : !isDesktop ? (
              <View style={styles.leftSpacer} />
            ) : null}
          </View>

          {/* Center: Logo (mobile), Title (when provided), or Nav links (desktop) */}
          <View style={[styles.center, Platform.OS === 'web' ? { pointerEvents: 'box-none' } : undefined]} {...(Platform.OS !== 'web' ? { pointerEvents: 'box-none' } : {})}>
            {title ? (
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
            ) : !isDesktop ? (
              <Pressable
                onPress={() => router.replace("/(tabs)")}
                style={styles.mobileLogoBtn}
                accessibilityRole="link"
                accessibilityLabel={t("nav.home")}
              >
                <View style={styles.mobileLogoCard}>
                  <Image
                    source={mobileLogoSource}
                    style={[styles.mobileLogoImage, { width: mobileLogoW, height: mobileLogoH }]}
                    resizeMode="contain"
                  />
                </View>
              </Pressable>
            ) : (
              <View style={[styles.navLinks, isRTL && styles.navLinksRTL]}>
                {navLinks.map((item) => {
                  const active = isNavItemActive(pathname || "", item.path, segments);
                  return (
                    <Pressable
                      key={item.path}
                      onPress={() => navTo(item.path)}
                      style={({ pressed }) => [
                        styles.navLink,
                        active && styles.navLinkActive,
                        pressed && styles.navLinkPressed,
                      ]}
                      accessibilityRole="link"
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[styles.navLinkText, active && styles.navLinkTextActive]}>
                        {t(item.labelKey)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          {/* Right: Language, Currency (desktop), Sign In / Sign Up or Profile, Hamburger (mobile) */}
          <View style={[styles.right, isRTL && styles.rightRTL]}>
            <LanguageSwitcher />
            {!showBack && (
              <>
                {isDesktop && (
                  <View style={styles.currencyWrap}>
                    <Text style={styles.currencyText}>{currencyCode()}</Text>
                  </View>
                )}
                {!isDesktop && (
                  <Pressable
                    onPress={() => setDrawerOpen(true)}
                    style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
                    accessibilityRole="button"
                    accessibilityLabel={t("common.open_menu")}
                  >
                    <MaterialCommunityIcons name="menu" size={26} color="#1e40af" />
                  </Pressable>
                )}
                {token ? (
                  <Pressable
                    onPress={() => router.push("/(tabs)/profile")}
                    hitSlop={HIT_SLOP}
                    style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
                    accessibilityRole="button"
                    accessibilityLabel={t("nav.profile")}
                  >
                    <MaterialCommunityIcons name="account-circle-outline" size={26} color="#1e40af" />
                  </Pressable>
                ) : (
                  <>
                    <Pressable
                      onPress={() => router.push("/(auth)/login")}
                      style={({ pressed }) => [styles.signInBtn, pressed && styles.signInBtnPressed]}
                      accessibilityRole="button"
                      accessibilityLabel={t("nav.sign_in")}
                    >
                      <Text style={styles.signInBtnText}>{t("nav.sign_in")}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => router.push("/(auth)/register")}
                      style={({ pressed }) => [styles.signUpBtn, pressed && styles.signUpBtnPressed]}
                      accessibilityRole="button"
                      accessibilityLabel={t("nav.sign_up")}
                    >
                      <Text style={styles.signUpBtnText}>{t("nav.sign_up")}</Text>
                    </Pressable>
                  </>
                )}
              </>
            )}
          </View>
        </View>
      </View>

      <MobileNavDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
    zIndex: 1000,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 1px 3px 0 rgb(0 0 0 / 0.06)" }
      : { elevation: 2, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3 }),
  },
  inner: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    maxWidth: "100%",
    overflow: "hidden",
  },
  left: { flexDirection: "row", alignItems: "center", minWidth: 44, flexShrink: 0 },
  leftRTL: { flexDirection: "row-reverse" },
  leftSpacer: { width: 44, minWidth: 44 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", marginHorizontal: 8, minWidth: 0 },
  right: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0, justifyContent: "flex-end", flexWrap: "wrap" },
  rightRTL: { flexDirection: "row-reverse" },
  iconBtn: {
    minWidth: TOUCH_MIN,
    minHeight: TOUCH_MIN,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 8,
  },
  iconBtnPressed: { backgroundColor: "rgba(30, 64, 175, 0.08)" },
  logoBtn: { padding: 4 },
  logoBtnPressed: { opacity: 0.9 },
  logoRow: { flexDirection: "row", alignItems: "center" },
  logoCard: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    paddingHorizontal: 8,
    paddingVertical: 4,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 3px 10px rgba(0,0,0,0.10)" }
      : { elevation: 3, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6 }),
  },
  logoImage: { width: 220, height: 80 },
  title: { fontSize: 18, fontWeight: "600", color: "#111827" },
  navLinks: { flexDirection: "row", alignItems: "center", gap: 8 },
  navLinksRTL: { flexDirection: "row-reverse" },
  navLink: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
  navLinkActive: {},
  navLinkPressed: { backgroundColor: "rgba(30, 64, 175, 0.06)" },
  navLinkText: { fontSize: 16, fontWeight: "500", color: "#1e40af" },
  navLinkTextActive: { fontWeight: "700", color: "#1e40af" },
  currencyWrap: { paddingHorizontal: 10, paddingVertical: 6 },
  currencyText: { fontSize: 14, fontWeight: "600", color: "#6b7280" },
  signInBtn: {
    minHeight: 44,
    paddingHorizontal: 20,
    paddingVertical: 12,
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#1e40af",
    backgroundColor: "#fff",
    ...(Platform.OS === "web" ? { boxShadow: "0 1px 3px rgba(0,0,0,0.08)" } : {}),
  },
  signInBtnPressed: { backgroundColor: "rgba(30, 64, 175, 0.06)", opacity: 0.95 },
  signInBtnText: { fontSize: 15, fontWeight: "700", color: "#1e40af" },
  signUpBtn: {
    minHeight: 44,
    paddingHorizontal: 20,
    paddingVertical: 12,
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "#1e40af",
    ...(Platform.OS === "web" ? { boxShadow: "0 2px 8px rgba(30,64,175,0.35)" } : { elevation: 2 }),
  },
  signUpBtnPressed: { opacity: 0.92 },
  signUpBtnText: { fontSize: 15, fontWeight: "700", color: "#fff" },
  mobileLogoBtn: { padding: 4 },
  mobileLogoCard: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  mobileLogoImage: {},
});
