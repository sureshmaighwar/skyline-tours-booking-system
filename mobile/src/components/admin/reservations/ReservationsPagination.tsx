import React, { useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  TextInput,
  I18nManager,
  useWindowDimensions,
  Platform,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { colors, radius, spacing, typography } from "@/components/ui/theme";

const PAGE_SIZES = [10, 20, 50, 100] as const;

export interface ReservationsPaginationProps {
  page: number;
  pageSize: number;
  totalCount: number;
  hasNext: boolean;
  hasPrevious: boolean;
  onPageChange: (p: number) => void;
  onPageSizeChange: (n: number) => void;
  labelFor: (key: string, def: string) => string;
}

export function ReservationsPagination({
  page,
  pageSize,
  totalCount,
  hasNext,
  hasPrevious,
  onPageChange,
  onPageSizeChange,
  labelFor,
}: ReservationsPaginationProps) {
  const { width } = useWindowDimensions();
  const wide = width >= 640;
  const [jump, setJump] = useState("");
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const from = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalCount);
  const rtl = I18nManager.isRTL;
  const rowDir = rtl ? ("row-reverse" as const) : ("row" as const);

  const applyJump = () => {
    const n = parseInt(jump, 10);
    if (!Number.isFinite(n) || n < 1) return;
    onPageChange(Math.min(totalPages, Math.max(1, n)));
    setJump("");
  };

  const windowSize = 2;
  const pages: number[] = [];
  const start = Math.max(1, page - windowSize);
  const end = Math.min(totalPages, page + windowSize);
  for (let i = start; i <= end; i++) pages.push(i);

  const pageChips = (
    <View style={[styles.pageNums, { flexDirection: rowDir }]}>
      {start > 1 ? (
        <>
          <Pressable onPress={() => onPageChange(1)} style={styles.pageChip} accessibilityRole="button">
            <Text style={styles.pageChipText}>1</Text>
          </Pressable>
          {start > 2 ? <Text style={styles.ellipsis}>…</Text> : null}
        </>
      ) : null}
      {pages.map((p) => (
        <Pressable
          key={p}
          onPress={() => onPageChange(p)}
          style={[styles.pageChip, p === page && styles.pageChipActive]}
          accessibilityRole="button"
          accessibilityState={{ selected: p === page }}
        >
          <Text style={[styles.pageChipText, p === page && styles.pageChipTextActive]}>{p}</Text>
        </Pressable>
      ))}
      {end < totalPages ? (
        <>
          {end < totalPages - 1 ? <Text style={styles.ellipsis}>…</Text> : null}
          <Pressable onPress={() => onPageChange(totalPages)} style={styles.pageChip} accessibilityRole="button">
            <Text style={styles.pageChipText}>{totalPages}</Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );

  const sizeChips = (
    <View style={[styles.sizeChips, { flexDirection: rowDir }]}>
      {PAGE_SIZES.map((n) => {
        const on = pageSize === n;
        return (
          <Pressable
            key={n}
            onPress={() => onPageSizeChange(n)}
            style={[styles.sizeChip, on && styles.sizeChipOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.sizeChipText, on && styles.sizeChipTextOn]}>{n}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={styles.wrap}>
      <Text style={styles.range}>
        {labelFor("reservations.pagination_showing", "Showing")}{" "}
        <Text style={styles.rangeStrong}>
          {from}-{to}
        </Text>{" "}
        {labelFor("reservations.pagination_of", "of")}{" "}
        <Text style={styles.rangeStrong}>{totalCount}</Text>
      </Text>

      <View style={[styles.toolbar, wide && styles.toolbarWide, { flexDirection: rowDir }]}>
        <Pressable
          onPress={() => onPageChange(page - 1)}
          disabled={!hasPrevious}
          style={[styles.chevronBtn, !hasPrevious && styles.chevronDisabled]}
          accessibilityRole="button"
          accessibilityLabel={labelFor("common.previous", "Previous")}
        >
          <MaterialCommunityIcons name="chevron-left" size={22} color={hasPrevious ? colors.primary : colors.gray300} />
        </Pressable>

        {pageChips}

        <Pressable
          onPress={() => onPageChange(page + 1)}
          disabled={!hasNext}
          style={[styles.chevronBtn, !hasNext && styles.chevronDisabled]}
          accessibilityRole="button"
          accessibilityLabel={labelFor("common.next", "Next")}
        >
          <MaterialCommunityIcons name="chevron-right" size={22} color={hasNext ? colors.primary : colors.gray300} />
        </Pressable>
      </View>

      <View style={[styles.metaRow, wide && styles.metaRowWide, { flexDirection: rowDir }]}>
        <View style={[styles.jumpGroup, { flexDirection: rowDir }]}>
          <Text style={styles.metaLabel}>{labelFor("reservations.jump_to", "Page")}</Text>
          <TextInput
            value={jump}
            onChangeText={setJump}
            onSubmitEditing={applyJump}
            keyboardType="number-pad"
            placeholder={`${page}`}
            placeholderTextColor={colors.gray400}
            style={styles.jumpInput}
            accessibilityLabel={labelFor("reservations.jump_page", "Page number")}
          />
          <Pressable onPress={applyJump} style={styles.goBtn} accessibilityRole="button">
            <Text style={styles.goBtnText}>{labelFor("common.go", "Go")}</Text>
          </Pressable>
        </View>

        <View style={[styles.sizeGroup, { flexDirection: rowDir }]}>
          <Text style={styles.metaLabel}>{labelFor("reservations.rows_per_page", "Per page")}</Text>
          {sizeChips}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[2],
    gap: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: spacing[2],
    backgroundColor: colors.gray50,
    borderRadius: radius.lg,
    marginHorizontal: spacing[1],
    ...(Platform.OS === "web"
      ? ({ maxWidth: 960, alignSelf: "center", width: "100%" } as const)
      : null),
  },
  range: {
    ...typography.sm,
    color: colors.gray600,
    textAlign: "center",
  },
  rangeStrong: { fontWeight: "700", color: colors.gray900 },
  toolbar: {
    alignItems: "center",
    justifyContent: "center",
    gap: spacing[2],
    flexWrap: "wrap",
  },
  toolbarWide: {
    flexWrap: "nowrap",
    gap: spacing[1],
  },
  chevronBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  chevronDisabled: {
    backgroundColor: colors.gray100,
    borderColor: colors.gray200,
  },
  pageNums: {
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    maxWidth: 320,
  },
  pageChip: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: spacing[2],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  pageChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pageChipText: { ...typography.sm, fontWeight: "600", color: colors.gray800 },
  pageChipTextActive: { color: colors.white },
  ellipsis: { ...typography.sm, color: colors.gray400, paddingHorizontal: 2 },
  metaRow: {
    alignItems: "center",
    justifyContent: "center",
    gap: spacing[3],
    flexWrap: "wrap",
    paddingTop: spacing[2],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  metaRowWide: {
    justifyContent: "space-between",
    paddingHorizontal: spacing[2],
    width: "100%",
  },
  jumpGroup: { alignItems: "center", gap: spacing[2] },
  sizeGroup: { alignItems: "center", gap: spacing[2] },
  metaLabel: { ...typography.xs, fontWeight: "600", color: colors.gray500, textTransform: "uppercase" },
  jumpInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    width: 52,
    height: 34,
    paddingVertical: 0,
    paddingHorizontal: spacing[2],
    textAlign: "center",
    ...typography.sm,
    fontWeight: "600",
    backgroundColor: colors.white,
  },
  goBtn: {
    paddingHorizontal: spacing[3],
    height: 34,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  goBtnText: { ...typography.xs, fontWeight: "700", color: colors.white, textTransform: "uppercase" },
  sizeChips: { gap: 4, alignItems: "center" },
  sizeChip: {
    minWidth: 40,
    height: 34,
    paddingHorizontal: spacing[2],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  sizeChipOn: { borderColor: colors.primary, backgroundColor: "#eff6ff" },
  sizeChipText: { ...typography.sm, fontWeight: "600", color: colors.gray700 },
  sizeChipTextOn: { color: colors.primary },
});
