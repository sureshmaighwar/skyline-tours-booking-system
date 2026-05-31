import React from "react";
import { View, Text, Pressable, StyleSheet, I18nManager } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { SearchBar } from "@/components/ui";
import { colors, spacing, radius, typography } from "@/components/ui/theme";
import { sortIndicator, toggleOrdering } from "@/components/admin/catalog/catalogUtils";

export type CatalogSortColumn = {
  key: string;
  label: string;
};

export interface CatalogTableToolbarProps {
  search: string;
  onSearchChange: (v: string) => void;
  searchPlaceholder: string;
  onRefresh: () => void;
  isRefetching?: boolean;
  refreshLabel: string;
  ordering?: string;
  onOrderingChange?: (ordering: string) => void;
  sortColumns?: CatalogSortColumn[];
  addLabel?: string;
  onAdd?: () => void;
  /** Extra chips/filters below search */
  filtersSlot?: React.ReactNode;
}

export function CatalogTableToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  onRefresh,
  isRefetching,
  refreshLabel,
  ordering = "",
  onOrderingChange,
  sortColumns,
  addLabel,
  onAdd,
  filtersSlot,
}: CatalogTableToolbarProps) {
  const rowDir = I18nManager.isRTL ? ("row-reverse" as const) : ("row" as const);
  const narrow = sortColumns && sortColumns.length > 0;

  return (
    <View style={styles.wrap}>
      <View style={[styles.topRow, { flexDirection: rowDir }]}>
        <View style={styles.searchWrap}>
          <SearchBar value={search} onChangeText={onSearchChange} placeholder={searchPlaceholder} />
        </View>
        <View style={[styles.actions, { flexDirection: rowDir }]}>
          <Pressable onPress={onRefresh} style={styles.refreshBtn} disabled={isRefetching}>
            <MaterialCommunityIcons
              name="refresh"
              size={20}
              color={colors.primary}
              style={isRefetching ? styles.spinning : undefined}
            />
            <Text style={styles.refreshText}>{refreshLabel}</Text>
          </Pressable>
          {onAdd && addLabel ? (
            <Pressable onPress={onAdd} style={styles.addBtn}>
              <MaterialCommunityIcons name="plus" size={18} color={colors.white} />
              <Text style={styles.addBtnText}>{addLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {filtersSlot}
      {narrow && onOrderingChange ? (
        <View style={[styles.sortRow, { flexDirection: rowDir }]}>
          <Text style={styles.sortLabel}>Sort</Text>
          {sortColumns!.map((col) => {
            const ind = sortIndicator(ordering, col.key);
            return (
              <Pressable
                key={col.key}
                onPress={() => onOrderingChange(toggleOrdering(ordering, col.key))}
                style={[styles.sortChip, ind != null && styles.sortChipOn]}
              >
                <Text style={[styles.sortChipText, ind != null && styles.sortChipTextOn]}>{col.label}</Text>
                {ind === "asc" ? (
                  <MaterialCommunityIcons name="arrow-up" size={14} color={colors.primaryDark} />
                ) : ind === "desc" ? (
                  <MaterialCommunityIcons name="arrow-down" size={14} color={colors.primaryDark} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing[3], marginBottom: spacing[3] },
  topRow: { alignItems: "flex-start", gap: spacing[3], flexWrap: "wrap" },
  searchWrap: { flex: 1, minWidth: 200 },
  actions: { alignItems: "center", gap: spacing[2], flexWrap: "wrap" },
  refreshBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 10, paddingHorizontal: 12 },
  refreshText: { ...typography.sm, color: colors.primary, fontWeight: "700" },
  spinning: { opacity: 0.5 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  addBtnText: { ...typography.sm, fontWeight: "800", color: colors.white },
  sortRow: { flexWrap: "wrap", alignItems: "center", gap: spacing[2] },
  sortLabel: { ...typography.xs, fontWeight: "700", color: colors.gray500, marginRight: 4 },
  sortChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.gray200,
  },
  sortChipOn: { borderColor: colors.primary, backgroundColor: "#eff6ff" },
  sortChipText: { ...typography.xs, color: colors.gray700, fontWeight: "600" },
  sortChipTextOn: { color: colors.primaryDark, fontWeight: "800" },
});
