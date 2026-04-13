/**
 * BottomNav: tab bar with icons, labels, active state, optional notification badge. Multi-language labels (pass translated). RTL-aware.
 */
import React from "react";

import { View, Text, Pressable, StyleSheet, ViewStyle, I18nManager } from "react-native";

import { colors, spacing, typography, radius } from "./theme";

export interface TabItem {
  key: string;
  label: string;
  icon: string;
  badge?: number | boolean;
}

export interface BottomNavProps {
  tabs: TabItem[];
  activeKey: string;
  onTabPress: (key: string) => void;
  style?: ViewStyle;
}

export function BottomNav({ tabs, activeKey, onTabPress, style }: BottomNavProps) {
  return (
    <View style={[styles.container, I18nManager.isRTL && styles.containerRTL, style]} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const isActive = tab.key === activeKey;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onTabPress(tab.key)}
            style={[styles.tab, isActive && styles.tabActive]}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={`${tab.label}${tab.badge ? ", notification" : ""}`}
          >
            <View style={styles.iconWrap}>
              <Text style={[styles.icon, isActive && styles.iconActive]}>
                {tab.icon}
              </Text>
              {tab.badge ? (
                <View style={styles.badge}>
                  {typeof tab.badge === "number" && tab.badge > 0 ? (
                    <Text style={styles.badgeText}>
                      {tab.badge > 99 ? "99+" : tab.badge}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
            <Text style={[styles.label, isActive && styles.labelActive]}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[4],
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.gray200,
    minHeight: 64,
  },
  containerRTL: {
    flexDirection: "row-reverse",
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing[2],
  },
  tabActive: {
    backgroundColor: colors.gray50,
    borderRadius: radius.md,
  },
  iconWrap: {
    position: "relative",
    marginBottom: spacing[1],
  },
  icon: {
    fontSize: 22,
    opacity: 0.7,
  },
  iconActive: {
    opacity: 1,
  },
  label: {
    ...typography.xs,
    color: colors.gray600,
  },
  labelActive: {
    color: colors.primary,
    fontWeight: "600",
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText: {
    ...typography.xs,
    color: colors.white,
    fontWeight: "700",
  },
});

export default BottomNav;
