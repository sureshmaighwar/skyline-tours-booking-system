/**
 * Role-filtered quick navigation from dashboard config (mobile menu items).
 */
import React, { useCallback } from "react";

import { View, Text, Pressable, ScrollView, StyleSheet, I18nManager } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

import { getMenuItemsForRole, resolveRoleFromUser } from "@/config/dashboard.config";
import { useAuthStore } from "@/store/authStore";

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

const ICON_MAP: Record<string, IconName> = {
  dashboard: "view-dashboard-outline",
  home: "home-outline",
  calendar: "calendar-check-outline",
  people: "account-group-outline",
  badge: "badge-account-outline",
  analytics: "chart-bar",
  lock: "lock-outline",
  build: "hammer-wrench",
  settings: "cog-outline",
  search: "magnify",
  person: "account-outline",
  list: "format-list-bulleted",
  cleaning_services: "spray-bottle",
};

function iconFor(key: string): IconName {
  return ICON_MAP[key] ?? "circle-outline";
}

export type RoleMenuProps = {
  /** Horizontal scroll (e.g. staff portal) or vertical list */
  variant?: "horizontal" | "vertical";
};

export function RoleMenu({ variant = "vertical" }: RoleMenuProps) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const role = resolveRoleFromUser(user);
  const items = getMenuItemsForRole(role);
  const isRTL = I18nManager.isRTL;

  const onNavigate = useCallback(
    (path: string) => {
      router.push(path as Parameters<typeof router.push>[0]);
    },
    [router]
  );

  if (!user || items.length === 0) return null;

  const content = items.map((item) => (
    <Pressable
      key={item.id}
      onPress={() => onNavigate(item.path)}
      style={({ pressed }) => [
        variant === "horizontal" ? styles.chip : styles.row,
        pressed && styles.pressed,
        isRTL && styles.rowRTL,
      ]}
      accessibilityRole="button"
      accessibilityLabel={item.title}
    >
      <MaterialCommunityIcons name={iconFor(item.icon)} size={22} color="#1e40af" />
      <Text style={[styles.label, variant === "horizontal" && styles.chipLabel]} numberOfLines={1}>
        {item.title}
      </Text>
    </Pressable>
  ));

  if (variant === "horizontal") {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.hScroll, isRTL && styles.hScrollRTL]}
      >
        {content}
      </ScrollView>
    );
  }

  return <View style={styles.col}>{content}</View>;
}

const styles = StyleSheet.create({
  col: { gap: 4 },
  hScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
  },
  hScrollRTL: { flexDirection: "row-reverse" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  rowRTL: { flexDirection: "row-reverse" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  pressed: { opacity: 0.85 },
  label: { fontSize: 15, fontWeight: "600", color: "#0f172a", flex: 1 },
  chipLabel: { flex: 0 },
});
