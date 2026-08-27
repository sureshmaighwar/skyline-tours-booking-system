import React from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { colors, radius, spacing, typography, shadows } from "@/components/ui/theme";
import { formatCurrency } from "@/utils/currency";
import {
  ROOM_COL_FLEX,
  ROOM_COL_WIDTH,
  ROOM_TABLE_COL_ORDER,
  isRoomListed,
  roomNameDisplay,
  roomTableMinWidth,
  roomTypeDisplay,
  toggleRoomOrdering,
} from "./roomManagementColumns";

export interface AdminRoomRow {
  id: number;
  room_number?: string;
  room_name?: string;
  description?: string;
  floor_number?: number;
  price_per_night?: string | number;
  status?: string;
  is_available?: boolean;
  has_active_reservations?: boolean;
  has_any_reservations?: boolean;
  room_type?: unknown;
  room_type_name?: string;
}

export interface RoomsDataTableProps {
  rows: AdminRoomRow[];
  loading?: boolean;
  ordering?: string;
  onOrderingChange: (ordering: string) => void;
  selectedIds: Set<number>;
  onToggleSelect: (id: number) => void;
  onSelectAllPage: () => void;
  allPageSelected: boolean;
  rowDir: "row" | "row-reverse";
  onView: (row: AdminRoomRow) => void;
  onEdit: (row: AdminRoomRow) => void;
  onDuplicate: (row: AdminRoomRow) => void;
  onToggleListed: (row: AdminRoomRow) => void;
  onDelete: (row: AdminRoomRow) => void;
  labels: {
    number: string;
    name: string;
    type: string;
    floor: string;
    price: string;
    status: string;
    available: string;
    actions: string;
    yes: string;
    no: string;
    view: string;
    edit: string;
    duplicate: string;
    listRoom: string;
    unlistRoom: string;
    delete: string;
    deleteBlocked: string;
    empty: string;
    scrollHint?: string;
  };
  statusLabel: (slug: string) => string;
}

const FLUID_BREAKPOINT = 720;

export function RoomsDataTable({
  rows,
  loading,
  ordering,
  onOrderingChange,
  selectedIds,
  onToggleSelect,
  onSelectAllPage,
  allPageSelected,
  rowDir,
  onView,
  onEdit,
  onDuplicate,
  onToggleListed,
  onDelete,
  labels,
  statusLabel,
}: RoomsDataTableProps) {
  const { width } = useWindowDimensions();
  const compact = width < 560;
  const fluid = width >= FLUID_BREAKPOINT;

  if (loading && rows.length === 0) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (compact) {
    return (
      <View style={styles.compactList}>
        {rows.length === 0 ? (
          <Text style={styles.empty}>{labels.empty}</Text>
        ) : (
          rows.map((row) => (
            <CompactRow
              key={row.id}
              row={row}
              rowDir={rowDir}
              selected={selectedIds.has(row.id)}
              onToggleSelect={() => onToggleSelect(row.id)}
              onView={() => onView(row)}
              onEdit={() => onEdit(row)}
              onDuplicate={() => onDuplicate(row)}
              onToggleListed={() => onToggleListed(row)}
              onDelete={() => onDelete(row)}
              labels={labels}
              statusLabel={statusLabel}
            />
          ))
        )}
      </View>
    );
  }

  const sortHandler = (col: string) => () => onOrderingChange(toggleRoomOrdering(ordering, col));

  const tableBody = (
    <View style={[styles.table, fluid && styles.tableFluid, !fluid && { minWidth: roomTableMinWidth() }]}>
      <View style={[styles.thead, { flexDirection: rowDir }]}>
        <HeaderCell w={ROOM_COL_WIDTH.select} fluid={fluid}>
          <Pressable onPress={onSelectAllPage} accessibilityRole="checkbox">
            <MaterialCommunityIcons
              name={allPageSelected ? "checkbox-marked" : "checkbox-blank-outline"}
              size={20}
              color={colors.primary}
            />
          </Pressable>
        </HeaderCell>
        {ROOM_TABLE_COL_ORDER.map((col) => (
          <HeaderCell
            key={col}
            w={ROOM_COL_WIDTH[col]}
            flex={fluid ? ROOM_COL_FLEX[col] : undefined}
            fluid={fluid}
            sortable={["number", "floor", "price", "available"].includes(col)}
            onSort={["number", "floor", "price", "available"].includes(col) ? sortHandler(col) : undefined}
            label={
              col === "number"
                ? labels.number
                : col === "name"
                  ? labels.name
                  : col === "type"
                    ? labels.type
                    : col === "floor"
                      ? labels.floor
                      : col === "price"
                        ? labels.price
                        : col === "status"
                          ? labels.status
                          : labels.available
            }
          />
        ))}
        <HeaderCell w={ROOM_COL_WIDTH.actions} fluid={fluid} label={labels.actions} />
      </View>
      {rows.length === 0 ? (
        <Text style={styles.empty}>{labels.empty}</Text>
      ) : (
        rows.map((row, idx) => {
          const blocked = row.has_any_reservations === true || row.has_active_reservations === true;
          const listed = isRoomListed(row);
          return (
            <View
              key={row.id}
              style={[
                styles.tr,
                { flexDirection: rowDir },
                !listed && styles.trUnlisted,
                idx % 2 === 1 && listed && styles.trAlt,
              ]}
            >
              <DataCell w={ROOM_COL_WIDTH.select} fluid={fluid}>
                <Pressable onPress={() => onToggleSelect(row.id)}>
                  <MaterialCommunityIcons
                    name={selectedIds.has(row.id) ? "checkbox-marked" : "checkbox-blank-outline"}
                    size={20}
                    color={colors.primary}
                  />
                </Pressable>
              </DataCell>
              <DataCell w={ROOM_COL_WIDTH.number} flex={fluid ? ROOM_COL_FLEX.number : undefined} fluid={fluid}>
                <Text style={styles.tdStrong}>{row.room_number}</Text>
              </DataCell>
              <DataCell w={ROOM_COL_WIDTH.name} flex={fluid ? ROOM_COL_FLEX.name : undefined} fluid={fluid}>
                <Text style={styles.td} numberOfLines={2}>
                  {roomNameDisplay(row as unknown as Record<string, unknown>) || "—"}
                </Text>
              </DataCell>
              <DataCell w={ROOM_COL_WIDTH.type} flex={fluid ? ROOM_COL_FLEX.type : undefined} fluid={fluid}>
                <Text style={styles.td} numberOfLines={1}>
                  {roomTypeDisplay(row as unknown as Record<string, unknown>) || "—"}
                </Text>
              </DataCell>
              <DataCell w={ROOM_COL_WIDTH.floor} flex={fluid ? ROOM_COL_FLEX.floor : undefined} fluid={fluid}>
                <Text style={styles.td}>{row.floor_number ?? "—"}</Text>
              </DataCell>
              <DataCell w={ROOM_COL_WIDTH.price} flex={fluid ? ROOM_COL_FLEX.price : undefined} fluid={fluid}>
                <Text style={styles.tdStrong}>{formatCurrency(row.price_per_night ?? 0)}</Text>
              </DataCell>
              <DataCell w={ROOM_COL_WIDTH.status} flex={fluid ? ROOM_COL_FLEX.status : undefined} fluid={fluid}>
                <StatusPill label={statusLabel(row.status ?? "")} slug={row.status ?? ""} />
              </DataCell>
              <DataCell w={ROOM_COL_WIDTH.available} flex={fluid ? ROOM_COL_FLEX.available : undefined} fluid={fluid}>
                <ListedBadge listed={listed} yes={labels.yes} no={labels.no} />
              </DataCell>
              <DataCell w={ROOM_COL_WIDTH.actions} fluid={fluid}>
                <View style={[styles.actions, { flexDirection: rowDir }]}>
                  <IconBtn name="eye-outline" onPress={() => onView(row)} label={labels.view} />
                  <IconBtn name="pencil-outline" onPress={() => onEdit(row)} label={labels.edit} />
                  <IconBtn name="content-copy" onPress={() => onDuplicate(row)} label={labels.duplicate} />
                  <IconBtn
                    name={listed ? "eye-off-outline" : "eye-outline"}
                    onPress={() => onToggleListed(row)}
                    label={listed ? labels.unlistRoom : labels.listRoom}
                  />
                  <IconBtn
                    name="delete-outline"
                    onPress={() => onDelete(row)}
                    label={blocked ? labels.deleteBlocked : labels.delete}
                    disabled={blocked}
                    danger
                  />
                </View>
              </DataCell>
            </View>
          );
        })
      )}
    </View>
  );

  if (fluid) {
    return <View style={styles.tableOuter}>{tableBody}</View>;
  }

  return (
    <View style={styles.tableOuter}>
      {labels.scrollHint ? <Text style={styles.scrollHint}>{labels.scrollHint}</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tableScroll}>
        {tableBody}
      </ScrollView>
    </View>
  );
}

function ListedBadge({ listed, yes, no }: { listed: boolean; yes: string; no: string }) {
  return (
    <View style={[styles.listedBadge, listed ? styles.listedYes : styles.listedNo]}>
      <Text style={[styles.listedText, listed ? styles.listedTextYes : styles.listedTextNo]}>{listed ? yes : no}</Text>
    </View>
  );
}

function CompactRow({
  row,
  rowDir,
  selected,
  onToggleSelect,
  onView,
  onEdit,
  onDuplicate,
  onToggleListed,
  onDelete,
  labels,
  statusLabel,
}: {
  row: AdminRoomRow;
  rowDir: "row" | "row-reverse";
  selected: boolean;
  onToggleSelect: () => void;
  onView: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onToggleListed: () => void;
  onDelete: () => void;
  labels: RoomsDataTableProps["labels"];
  statusLabel: (s: string) => string;
}) {
  const blocked = row.has_any_reservations === true || row.has_active_reservations === true;
  const listed = isRoomListed(row);
  return (
    <View style={[styles.card, !listed && styles.cardUnlisted]}>
      <View style={[styles.cardTop, { flexDirection: rowDir }]}>
        <Pressable onPress={onToggleSelect}>
          <MaterialCommunityIcons
            name={selected ? "checkbox-marked" : "checkbox-blank-outline"}
            size={22}
            color={colors.primary}
          />
        </Pressable>
        <View style={styles.cardMain}>
          <Text style={styles.cardTitle}>
            {row.room_number} · {formatCurrency(row.price_per_night ?? 0)}
          </Text>
          <Text style={styles.cardSub} numberOfLines={2}>
            {roomNameDisplay(row as unknown as Record<string, unknown>) || roomTypeDisplay(row as unknown as Record<string, unknown>)}
          </Text>
          <Text style={styles.cardMeta}>
            {labels.floor} {row.floor_number ?? "—"} · {statusLabel(row.status ?? "")} · {listed ? labels.yes : labels.no}
          </Text>
        </View>
      </View>
      <View style={[styles.actions, { flexDirection: rowDir }]}>
        <IconBtn name="eye-outline" onPress={onView} label={labels.view} />
        <IconBtn name="pencil-outline" onPress={onEdit} label={labels.edit} />
        <IconBtn name="content-copy" onPress={onDuplicate} label={labels.duplicate} />
        <IconBtn
          name={listed ? "eye-off-outline" : "eye-outline"}
          onPress={onToggleListed}
          label={listed ? labels.unlistRoom : labels.listRoom}
        />
        <IconBtn name="delete-outline" onPress={onDelete} label={labels.delete} disabled={blocked} danger />
      </View>
    </View>
  );
}

function HeaderCell({
  w,
  flex,
  fluid,
  label,
  sortable,
  onSort,
  children,
}: {
  w: number;
  flex?: number;
  fluid?: boolean;
  label?: string;
  sortable?: boolean;
  onSort?: () => void;
  children?: React.ReactNode;
}) {
  const sizing =
    fluid && flex != null
      ? { flex, minWidth: w, flexShrink: 1 as const }
      : { width: w, minWidth: w };
  return (
    <Pressable onPress={sortable ? onSort : undefined} style={[styles.th, sizing]}>
      {children ?? (
        <Text style={styles.thText} numberOfLines={2}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

function DataCell({
  w,
  flex,
  fluid,
  children,
}: {
  w: number;
  flex?: number;
  fluid?: boolean;
  children: React.ReactNode;
}) {
  const sizing =
    fluid && flex != null
      ? { flex, minWidth: w, flexShrink: 1 as const }
      : { width: w, minWidth: w };
  return (
    <View style={[styles.tdCell, sizing]}>
      <View style={styles.tdClip}>{children}</View>
    </View>
  );
}

function StatusPill({ label, slug }: { label: string; slug: string }) {
  const bg = slug === "available" ? "#dcfce7" : slug === "maintenance" ? "#fef3c7" : colors.gray100;
  const fg = slug === "available" ? "#166534" : slug === "maintenance" ? "#92400e" : colors.gray700;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={[styles.pillText, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function IconBtn({
  name,
  onPress,
  label,
  danger,
  disabled,
}: {
  name: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
  label: string;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed, disabled && styles.iconBtnDisabled]}
    >
      <MaterialCommunityIcons name={name} size={18} color={disabled ? colors.gray400 : danger ? colors.error : colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: spacing[8], alignItems: "center" },
  tableOuter: {
    width: "100%",
    alignSelf: "stretch",
    minHeight: 200,
    borderWidth: 1,
    borderColor: colors.gray100,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.white,
    ...shadows.sm,
  },
  tableScroll: { marginBottom: 0 },
  scrollHint: {
    ...typography.xs,
    color: colors.gray500,
    paddingHorizontal: spacing[3],
    paddingTop: spacing[2],
    fontStyle: "italic",
  },
  table: { overflow: "hidden" },
  tableFluid: { width: "100%" as unknown as number },
  thead: { backgroundColor: colors.gray50, borderBottomWidth: 1, borderBottomColor: colors.gray100 },
  th: { paddingVertical: spacing[3], paddingHorizontal: spacing[2], justifyContent: "center" },
  thText: { ...typography.xs, fontWeight: "800", color: colors.gray600, textTransform: "uppercase", lineHeight: 16 },
  tr: { borderBottomWidth: 1, borderBottomColor: colors.gray100, backgroundColor: colors.white, alignItems: "center" },
  trAlt: { backgroundColor: "#fafafa" },
  trUnlisted: { backgroundColor: "#f8fafc", opacity: 0.92 },
  tdCell: { paddingVertical: spacing[3], paddingHorizontal: spacing[2], justifyContent: "center" },
  tdClip: { flex: 1, minWidth: 0, overflow: "hidden" },
  td: { ...typography.sm, color: colors.gray800 },
  tdStrong: { ...typography.sm, fontWeight: "700", color: colors.gray900 },
  actions: { gap: 4, flexWrap: "wrap" },
  iconBtn: { padding: 6, borderRadius: radius.md, backgroundColor: colors.gray50 },
  iconBtnPressed: { opacity: 0.85 },
  iconBtnDisabled: { opacity: 0.4 },
  empty: { ...typography.sm, color: colors.gray500, padding: spacing[6], textAlign: "center" },
  pill: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full },
  pillText: { ...typography.xs, fontWeight: "700" },
  listedBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  listedYes: { backgroundColor: "#dcfce7" },
  listedNo: { backgroundColor: colors.gray100 },
  listedText: { ...typography.xs, fontWeight: "700" },
  listedTextYes: { color: "#166534" },
  listedTextNo: { color: colors.gray600 },
  compactList: { gap: spacing[3] },
  card: {
    borderWidth: 1,
    borderColor: colors.gray100,
    borderRadius: radius.lg,
    padding: spacing[3],
    backgroundColor: colors.white,
  },
  cardUnlisted: { backgroundColor: "#f8fafc", borderColor: colors.gray200 },
  cardTop: { gap: spacing[3], alignItems: "flex-start", marginBottom: spacing[2] },
  cardMain: { flex: 1, minWidth: 0 },
  cardTitle: { ...typography.base, fontWeight: "800", color: colors.gray900 },
  cardSub: { ...typography.sm, color: colors.gray600, marginTop: 2 },
  cardMeta: { ...typography.xs, color: colors.gray500, marginTop: 4 },
});
