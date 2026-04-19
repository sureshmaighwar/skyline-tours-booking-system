/**
 * Inline report column picker: search, select/deselect all, grid of toggles (3–4 per row on wide web).
 */
import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  I18nManager,
  StyleSheet,
  useWindowDimensions,
  Platform,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { colors, spacing, radius, typography, shadows } from "@/components/ui/theme";

import type { ReportColumnDef } from "./reportColumns";

export interface ReportColumnGridProps {
  columns: ReportColumnDef[];
  selectedIds: string[];
  onSelectedIdsChange: (ids: string[]) => void;
  searchPlaceholder: string;
  selectAllLabel: string;
  deselectAllLabel: string;
  selectedSummary: string;
  noResultsLabel: string;
}

export function ReportColumnGrid({
  columns,
  selectedIds,
  onSelectedIdsChange,
  searchPlaceholder,
  selectAllLabel,
  deselectAllLabel,
  selectedSummary,
  noResultsLabel,
}: ReportColumnGridProps) {
  const [search, setSearch] = useState("");
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filtered = useMemo(() => {
    if (!search.trim()) return columns;
    const q = search.trim().toLowerCase();
    return columns.filter((c) => c.label.toLowerCase().includes(q) || c.id.toLowerCase().includes(q));
  }, [columns, search]);

  const colWidthPct = width >= 960 ? 23 : width >= 560 ? 30 : 48;

  const toggle = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectedIdsChange(Array.from(next));
  };

  const selectAllFiltered = () => {
    const next = new Set(selectedIds);
    filtered.forEach((c) => next.add(c.id));
    onSelectedIdsChange(Array.from(next));
  };

  const deselectAllFiltered = () => {
    const next = new Set(selectedIds);
    filtered.forEach((c) => next.delete(c.id));
    onSelectedIdsChange(Array.from(next));
  };

  return (
    <View style={styles.wrap}>
      <View style={[styles.toolbar, { flexDirection: rowDir }]}>
        <View style={[styles.searchBox, isRTL && styles.searchBoxRtl]}>
          <MaterialCommunityIcons name="magnify" size={18} color={colors.gray500} />
          <TextInput
            style={styles.searchInput}
            placeholder={searchPlaceholder}
            placeholderTextColor={colors.gray500}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch("")} hitSlop={8} accessibilityRole="button">
              <MaterialCommunityIcons name="close-circle" size={18} color={colors.gray400} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={[styles.actions, { flexDirection: rowDir }]}>
        <View style={[styles.actionPills, { flexDirection: rowDir }]}>
          <Pressable onPress={selectAllFiltered} style={({ pressed }) => [styles.pillBtn, pressed && styles.pillBtnPressed]}>
            <MaterialCommunityIcons name="checkbox-multiple-marked" size={16} color={colors.primary} />
            <Text style={styles.pillBtnText}>{selectAllLabel}</Text>
          </Pressable>
          <Pressable onPress={deselectAllFiltered} style={({ pressed }) => [styles.pillBtn, pressed && styles.pillBtnPressed]}>
            <MaterialCommunityIcons name="checkbox-multiple-blank-outline" size={16} color={colors.gray700} />
            <Text style={[styles.pillBtnText, styles.pillBtnTextMuted]}>{deselectAllLabel}</Text>
          </Pressable>
        </View>
        <Text style={styles.countText}>{selectedSummary}</Text>
      </View>

      <View style={styles.grid}>
        {filtered.length === 0 ? (
          <Text style={styles.empty}>{noResultsLabel}</Text>
        ) : (
          filtered.map((col) => {
            const on = selectedSet.has(col.id);
            return (
              <Pressable
                key={col.id}
                onPress={() => toggle(col.id)}
                style={({ hovered, pressed }) => [
                  styles.tile,
                  { width: `${colWidthPct}%`, minWidth: 108, maxWidth: "100%" },
                  on && styles.tileOn,
                  (hovered || pressed) && styles.tileHover,
                ]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
              >
                <MaterialCommunityIcons
                  name={on ? "checkbox-marked-circle" : "checkbox-blank-circle-outline"}
                  size={20}
                  color={on ? colors.primary : colors.gray400}
                  style={styles.tileIcon}
                />
                <Text style={[styles.tileLabel, on && styles.tileLabelOn]} numberOfLines={2}>
                  {col.label}
                </Text>
              </Pressable>
            );
          })
        )}
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    padding: spacing[3],
    backgroundColor: colors.gray50,
    ...shadows.sm,
  },
  toolbar: {
    marginBottom: spacing[2],
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderInput,
    paddingHorizontal: spacing[3],
    paddingVertical: Platform.OS === "web" ? 10 : spacing[2],
  },
  searchBoxRtl: {
    flexDirection: "row-reverse",
  },
  searchInput: {
    flex: 1,
    ...typography.sm,
    color: colors.gray900,
    paddingVertical: 0,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}),
  },
  actions: {
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
    marginBottom: spacing[3],
  },
  actionPills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
    alignItems: "center",
  },
  pillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
    borderRadius: radius.full,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillBtnPressed: {
    backgroundColor: colors.gray100,
  },
  pillBtnText: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.primary,
  },
  pillBtnTextMuted: {
    color: colors.gray700,
  },
  countText: {
    ...typography.xs,
    fontWeight: "600",
    color: colors.gray600,
    flexShrink: 0,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
  },
  tile: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing[2],
    padding: spacing[3],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  tileOn: {
    borderColor: colors.primaryLight,
    backgroundColor: "#eff6ff",
  },
  tileHover: {
    borderColor: colors.primaryLight,
  },
  tileIcon: {
    marginTop: 1,
  },
  tileLabel: {
    ...typography.sm,
    fontWeight: "600",
    color: colors.gray800,
    flex: 1,
  },
  tileLabelOn: {
    color: colors.primaryDark,
  },
  empty: {
    ...typography.sm,
    color: colors.gray500,
    paddingVertical: spacing[4],
    textAlign: "center",
    width: "100%",
  },
});
