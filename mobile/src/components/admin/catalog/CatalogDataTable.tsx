import React from "react";
import { View, Text, ScrollView, Pressable, StyleSheet, ActivityIndicator, useWindowDimensions } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { colors, spacing, radius, typography, shadows } from "@/components/ui/theme";
import { sortIndicator, toggleOrdering } from "@/components/admin/catalog/catalogUtils";

export type CatalogColumnDef = {
  id: string;
  label: string;
  flex?: number;
  width?: number;
  minWidth?: number;
  align?: "left" | "center" | "right";
  sortKey?: string;
};

export interface CatalogDataTableProps {
  columns: CatalogColumnDef[];
  children: React.ReactNode;
  isLoading?: boolean;
  emptyMessage?: string;
  scrollHint?: string;
  ordering?: string;
  onOrderingChange?: (ordering: string) => void;
}

const FLUID_MIN_WIDTH = 720;

export function CatalogDataTable({
  columns,
  children,
  isLoading,
  emptyMessage,
  scrollHint,
  ordering,
  onOrderingChange,
}: CatalogDataTableProps) {
  const { width } = useWindowDimensions();
  const fluid = width >= FLUID_MIN_WIDTH;
  const minTableWidth = columns.reduce((sum, c) => sum + (c.width ?? (c.minWidth ?? 72)), 0);

  const header = (
    <View style={[styles.thead, fluid && styles.theadFluid]}>
      {columns.map((col) => {
        const ind = col.sortKey && ordering ? sortIndicator(ordering, col.sortKey) : null;
        const canSort = col.sortKey && onOrderingChange;
        const cellStyle = [
          styles.th,
          col.flex != null ? { flex: col.flex } : col.width != null ? { width: col.width } : { minWidth: col.minWidth ?? 72 },
          col.align === "center" && styles.alignCenter,
          col.align === "right" && styles.alignRight,
        ];
        if (canSort) {
          return (
            <Pressable
              key={col.id}
              onPress={() => onOrderingChange!(toggleOrdering(ordering!, col.sortKey!))}
              style={cellStyle}
            >
              <Text style={styles.thText}>{col.label}</Text>
              {ind === "asc" ? (
                <MaterialCommunityIcons name="chevron-up" size={14} color={colors.primary} />
              ) : ind === "desc" ? (
                <MaterialCommunityIcons name="chevron-down" size={14} color={colors.primary} />
              ) : null}
            </Pressable>
          );
        }
        return (
          <Text key={col.id} style={[...cellStyle, styles.thText]}>
            {col.label}
          </Text>
        );
      })}
    </View>
  );

  return (
    <View style={styles.card}>
      {scrollHint && !fluid ? <Text style={styles.hint}>{scrollHint}</Text> : null}
      <ScrollView horizontal={!fluid} showsHorizontalScrollIndicator={!fluid} contentContainerStyle={!fluid ? { minWidth: minTableWidth } : undefined}>
        <View style={[styles.inner, fluid && { width: "100%" }]}>
          {header}
          {isLoading ? (
            <ActivityIndicator style={styles.loader} color={colors.primary} />
          ) : (
            children
          )}
          {!isLoading && emptyMessage ? (
            <Text style={styles.empty}>{emptyMessage}</Text>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

export function CatalogTableRow({ children, selected, onPress }: { children: React.ReactNode; selected?: boolean; onPress?: () => void }) {
  const inner = (
    <View style={[styles.tr, selected && styles.trSelected]}>{children}</View>
  );
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [pressed && styles.trPressed]}>
        {inner}
      </Pressable>
    );
  }
  return inner;
}

export function CatalogTableCell({
  children,
  flex,
  width,
  minWidth,
  align,
}: {
  children: React.ReactNode;
  flex?: number;
  width?: number;
  minWidth?: number;
  align?: "left" | "center" | "right";
}) {
  return (
    <View
      style={[
        styles.td,
        flex != null ? { flex } : width != null ? { width } : { minWidth: minWidth ?? 72 },
        align === "center" && styles.alignCenter,
        align === "right" && styles.alignRight,
      ]}
    >
      {typeof children === "string" || typeof children === "number" ? (
        <Text style={styles.tdText} numberOfLines={2}>
          {children}
        </Text>
      ) : (
        children
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: colors.gray100,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    overflow: "hidden",
    ...shadows.sm,
  },
  hint: { ...typography.xs, color: colors.gray500, paddingHorizontal: spacing[3], paddingTop: spacing[2] },
  inner: { minWidth: "100%" },
  thead: { flexDirection: "row", backgroundColor: colors.gray50, paddingVertical: spacing[2], paddingHorizontal: spacing[2], alignItems: "center" },
  theadFluid: { width: "100%" },
  th: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 4 },
  thText: { ...typography.xs, fontWeight: "800", color: colors.gray600 },
  tr: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[2],
    borderBottomWidth: 1,
    borderBottomColor: colors.gray100,
  },
  trSelected: { backgroundColor: "#eff6ff" },
  trPressed: { opacity: 0.85 },
  td: { paddingHorizontal: 4, justifyContent: "center" },
  tdText: { ...typography.sm, color: colors.gray800 },
  alignCenter: { alignItems: "center" },
  alignRight: { alignItems: "flex-end" },
  loader: { padding: spacing[6] },
  empty: { ...typography.sm, color: colors.gray500, padding: spacing[6], textAlign: "center" },
});
