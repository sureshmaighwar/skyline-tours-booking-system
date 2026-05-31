import React from "react";

import { View, Text, Pressable, I18nManager, StyleSheet, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { SearchBar } from "@/components/ui";
import { colors, radius, spacing, surfaces, typography } from "@/components/ui/theme";
import { useTranslation } from "react-i18next";

export interface GuestToolbarProps {
  searchValue: string;
  onSearchChange: (v: string) => void;
  searchPlaceholder: string;
  sortLabel: string;
  onSortPress: () => void;
  viewMode: "grid" | "list";
  onViewModeChange: (mode: "grid" | "list") => void;
  onFiltersPress: () => void;
  filterCount?: number;
  sticky?: boolean;
}

export function GuestToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  sortLabel,
  onSortPress,
  viewMode,
  onViewModeChange,
  onFiltersPress,
  filterCount = 0,
  sticky,
}: GuestToolbarProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;

  return (
    <View style={[styles.wrap, sticky && styles.sticky]}>
      <SearchBar value={searchValue} onChangeText={onSearchChange} placeholder={searchPlaceholder} />
      <View style={[styles.row, isRTL && styles.rowRTL]}>
        <Pressable
          onPress={onSortPress}
          style={({ pressed, hovered }) => [
            styles.pillBtn,
            (pressed || (Platform.OS === "web" && hovered)) && styles.pillBtnActive,
          ]}
        >
          <MaterialCommunityIcons name="sort" size={18} color={colors.primary} />
          <Text style={styles.pillText} numberOfLines={1}>
            {sortLabel}
          </Text>
        </Pressable>
        <View style={[styles.toggleGroup, isRTL && styles.rowRTL]}>
          <Pressable
            onPress={() => onViewModeChange("grid")}
            style={[styles.iconToggle, viewMode === "grid" && styles.iconToggleOn]}
            accessibilityLabel="Grid view"
          >
            <MaterialCommunityIcons
              name="view-grid-outline"
              size={20}
              color={viewMode === "grid" ? colors.white : colors.gray600}
            />
          </Pressable>
          <Pressable
            onPress={() => onViewModeChange("list")}
            style={[styles.iconToggle, viewMode === "list" && styles.iconToggleOn]}
            accessibilityLabel="List view"
          >
            <MaterialCommunityIcons
              name="view-list-outline"
              size={20}
              color={viewMode === "list" ? colors.white : colors.gray600}
            />
          </Pressable>
        </View>
        <Pressable
          onPress={onFiltersPress}
          style={({ pressed, hovered }) => [
            styles.filterBtn,
            (pressed || (Platform.OS === "web" && hovered)) && styles.filterBtnActive,
          ]}
        >
          <MaterialCommunityIcons name="filter-variant" size={20} color={colors.primary} />
          <Text style={styles.filterText}>{t("rooms.filters.title")}</Text>
          {filterCount > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{filterCount > 9 ? "9+" : filterCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing[3],
    paddingVertical: spacing[4],
    paddingHorizontal: spacing[6],
    backgroundColor: surfaces.card,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing[4],
  },
  sticky: {
    ...(Platform.OS === "web"
      ? ({ position: "sticky", top: 0, zIndex: 20 } as object)
      : {}),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing[2],
  },
  rowRTL: {
    flexDirection: "row-reverse",
  },
  pillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.gray50,
    maxWidth: 200,
  },
  pillBtnActive: {
    backgroundColor: "rgba(30, 64, 175, 0.08)",
  },
  pillText: {
    ...typography.sm,
    fontWeight: "600",
    color: colors.primary,
    flexShrink: 1,
  },
  toggleGroup: {
    flexDirection: "row",
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  iconToggle: {
    padding: 10,
    backgroundColor: colors.gray50,
  },
  iconToggleOn: {
    backgroundColor: colors.primary,
  },
  filterBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: radius.lg,
    backgroundColor: "rgba(30, 64, 175, 0.1)",
    marginLeft: "auto",
  },
  filterBtnActive: {
    opacity: 0.9,
  },
  filterText: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.primary,
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.white,
  },
});
