/**
 * Admin navigation drawer — full list of allowed admin tabs (replaces crowded bottom bar on small screens).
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
import { useRouter, useSegments } from "expo-router";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";

import { colors, spacing, radius } from "@/components/ui/theme";
import {
  getAdminTabScreenNamesForRole,
  resolveRoleFromUser,
} from "@/config/dashboard.config";
import { useTranslation } from "@/hooks/useTranslation";
import type { AuthState } from "@/shared";
import { useAuthStore } from "@/store/authStore";

const DRAWER_WIDTH = 300;
const ANIM_DURATION = 250;

type TabDef = { name: string; path: string; labelKey: string; icon: string };

const ADMIN_TAB_DEFS: TabDef[] = [
  { name: "index", path: "/(admin)", labelKey: "admin.dashboard", icon: "view-dashboard-outline" },
  { name: "dashboard", path: "/(admin)/dashboard", labelKey: "admin.dashboard", icon: "monitor-dashboard" },
  { name: "users", path: "/(admin)/users", labelKey: "admin.users", icon: "account-group-outline" },
  { name: "user-types", path: "/(admin)/user-types", labelKey: "admin.user_types", icon: "shield-account-outline" },
  { name: "rooms", path: "/(admin)/rooms", labelKey: "admin.rooms", icon: "bed-outline" },
  { name: "reservations", path: "/(admin)/reservations", labelKey: "admin.reservations", icon: "calendar-check-outline" },
  { name: "reports", path: "/(admin)/reports", labelKey: "admin.reports", icon: "chart-bar" },
  { name: "system-health", path: "/(admin)/system-health", labelKey: "admin.system_health", icon: "heart-pulse" },
  { name: "door-locks", path: "/(admin)/door-locks", labelKey: "admin.door_locks.title", icon: "lock-outline" },
  { name: "maintenance", path: "/(admin)/maintenance", labelKey: "admin.maintenance_tab", icon: "hammer-wrench" },
  { name: "settings", path: "/(admin)/settings", labelKey: "admin.settings", icon: "cog-outline" },
  {
    name: "ota-room-mappings",
    path: "/(admin)/ota-room-mappings",
    labelKey: "admin.ota_room_mappings",
    icon: "map-marker-path",
  },
];

export interface AdminNavDrawerProps {
  visible: boolean;
  onClose: () => void;
}

function isAdminTabActive(segments: string[], tabName: string): boolean {
  if (segments[0] !== "(admin)") return false;
  const s1 = segments[1];
  if (tabName === "index") return !s1 || s1 === "index";
  if (tabName === "dashboard") return s1 === "dashboard";
  if (tabName === "ota-room-mappings") return s1 === "ota-room-mappings";
  return s1 === tabName;
}

export function AdminNavDrawer({ visible, onClose }: AdminNavDrawerProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const segments = useSegments() as string[];
  const user = useAuthStore((s: AuthState) => s.user);
  const roleKey = resolveRoleFromUser(user);
  const allowed = getAdminTabScreenNamesForRole(roleKey, user);
  const isRTL = I18nManager.isRTL;
  const [showModal, setShowModal] = useState(visible);
  /** LTR: drawer slides from left; RTL: from right */
  const translateX = useSharedValue(isRTL ? DRAWER_WIDTH : -DRAWER_WIDTH);
  const overlayOpacity = useSharedValue(0);

  const items = ADMIN_TAB_DEFS.filter((d) => allowed.has(d.name)).filter(
    (d) => !(d.name === "index" && allowed.has("dashboard"))
  );

  useEffect(() => {
    if (visible) {
      setShowModal(true);
      translateX.value = withTiming(0, { duration: ANIM_DURATION });
      overlayOpacity.value = withTiming(1, { duration: ANIM_DURATION });
    } else {
      translateX.value = withTiming(isRTL ? DRAWER_WIDTH : -DRAWER_WIDTH, { duration: ANIM_DURATION });
      overlayOpacity.value = withTiming(0, { duration: ANIM_DURATION });
      const timer = setTimeout(() => setShowModal(false), ANIM_DURATION + 50);
      return () => clearTimeout(timer);
    }
  }, [visible, isRTL]);

  const drawerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const navigate = (path: string) => {
    onClose();
    setTimeout(() => {
      router.replace(path as `${string}`);
    }, 80);
  };

  if (!showModal && !visible) return null;

  return (
    <Modal visible={showModal} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.modal}>
        <Animated.View style={[styles.overlay, overlayStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("common.close")} />
        </Animated.View>
        <Animated.View
          style={[
            styles.drawer,
            isRTL ? styles.drawerRTL : styles.drawerLTR,
            drawerStyle,
          ]}
        >
          <View style={[styles.drawerHeader, isRTL && styles.drawerHeaderRTL]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.drawerTitle}>{t("admin.title", { defaultValue: "Admin" })}</Text>
              <Text style={styles.drawerHint}>
                {t("admin.nav_drawer_hint", { defaultValue: "Go to any section" })}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
            >
              <MaterialCommunityIcons name="close" size={26} color={colors.gray700} />
            </Pressable>
          </View>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            {items.map((item) => {
              const active = isAdminTabActive(segments, item.name);
              const label = t(item.labelKey, {
                defaultValue:
                  item.name === "system-health"
                    ? "System"
                    : item.name === "maintenance"
                      ? "Maintenance"
                      : item.name,
              });
              return (
                <Pressable
                  key={item.name + item.path}
                  onPress={() => navigate(item.path)}
                  style={({ pressed }) => [
                    styles.row,
                    active && styles.rowActive,
                    pressed && styles.rowPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <MaterialCommunityIcons name={item.icon as any} size={22} color={active ? colors.primary : colors.gray600} />
                  <Text style={[styles.rowLabel, active && styles.rowLabelActive]} numberOfLines={2}>
                    {label}
                  </Text>
                  {active ? (
                    <MaterialCommunityIcons name="chevron-right" size={20} color={colors.primary} />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modal: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  drawer: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
    backgroundColor: colors.white,
    paddingTop: Platform.OS === "ios" ? 56 : 48,
    paddingHorizontal: spacing[3],
    paddingBottom: spacing[4],
    borderRightWidth: 1,
    borderRightColor: colors.border,
    ...(Platform.OS === "web"
      ? { boxShadow: "4px 0 24px rgba(0,0,0,0.12)" }
      : {
          elevation: 16,
          shadowColor: "#000",
          shadowOffset: { width: 4, height: 0 },
          shadowOpacity: 0.15,
          shadowRadius: 12,
        }),
  },
  drawerLTR: { left: 0 },
  drawerRTL: { right: 0, borderRightWidth: 0, borderLeftWidth: 1, borderLeftColor: colors.border },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing[2],
    marginBottom: spacing[2],
  },
  drawerHeaderRTL: { flexDirection: "row-reverse" },
  drawerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.gray900,
    marginBottom: 4,
  },
  drawerHint: {
    fontSize: 13,
    color: colors.gray500,
  },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: spacing[6], gap: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[2],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "transparent",
  },
  rowActive: {
    backgroundColor: "rgba(30, 64, 175, 0.08)",
    borderColor: "rgba(30, 64, 175, 0.25)",
  },
  rowPressed: { opacity: 0.85 },
  rowLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
    color: colors.gray800,
  },
  rowLabelActive: { color: colors.primary, fontWeight: "700" },
});
