import React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { Input } from "@/components/ui";
import { colors, radius, spacing, typography } from "@/components/ui/theme";

const STATUS_OPTIONS = ["available", "booked", "maintenance"] as const;

export interface RoomsFilterState {
  status: string[];
  roomTypeIds: number[];
  floor?: number;
  isAvailable?: boolean;
  priceMin: string;
  priceMax: string;
}

export interface RoomsFilterPanelProps {
  expanded: boolean;
  onToggleExpanded: () => void;
  filters: RoomsFilterState;
  onChange: (patch: Partial<RoomsFilterState>) => void;
  roomTypes: { id: number; type?: string; name?: string }[];
  floors: number[];
  rowDir: "row" | "row-reverse";
  labels: {
    filters: string;
    status: string;
    roomType: string;
    floor: string;
    availability: string;
    priceRange: string;
    all: string;
    available: string;
    unavailable: string;
    clear: string;
  };
  statusLabel: (slug: string) => string;
}

export function RoomsFilterPanel({
  expanded,
  onToggleExpanded,
  filters,
  onChange,
  roomTypes,
  floors,
  rowDir,
  labels,
  statusLabel,
}: RoomsFilterPanelProps) {
  const toggleStatus = (s: string) => {
    const set = new Set(filters.status);
    if (set.has(s)) set.delete(s);
    else set.add(s);
    onChange({ status: Array.from(set) });
  };

  const toggleType = (id: number) => {
    const set = new Set(filters.roomTypeIds);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    onChange({ roomTypeIds: Array.from(set) });
  };

  const clear = () =>
    onChange({
      status: [],
      roomTypeIds: [],
      floor: undefined,
      isAvailable: undefined,
      priceMin: "",
      priceMax: "",
    });

  return (
    <View style={styles.wrap}>
      <Pressable onPress={onToggleExpanded} style={[styles.header, { flexDirection: rowDir }]}>
        <MaterialCommunityIcons name={expanded ? "chevron-up" : "chevron-down"} size={20} color={colors.primary} />
        <Text style={styles.headerText}>{labels.filters}</Text>
      </Pressable>
      {expanded ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          <FilterBlock title={labels.status}>
            {STATUS_OPTIONS.map((s) => (
              <Chip key={s} active={filters.status.includes(s)} label={statusLabel(s)} onPress={() => toggleStatus(s)} />
            ))}
          </FilterBlock>
          {roomTypes.length > 0 ? (
            <FilterBlock title={labels.roomType}>
              {roomTypes.map((rt) => (
                <Chip
                  key={rt.id}
                  active={filters.roomTypeIds.includes(rt.id)}
                  label={rt.type ?? rt.name ?? `#${rt.id}`}
                  onPress={() => toggleType(rt.id)}
                />
              ))}
            </FilterBlock>
          ) : null}
          {floors.length > 0 ? (
            <FilterBlock title={labels.floor}>
              <Chip active={filters.floor === undefined} label={labels.all} onPress={() => onChange({ floor: undefined })} />
              {floors.map((f) => (
                <Chip key={f} active={filters.floor === f} label={String(f)} onPress={() => onChange({ floor: f })} />
              ))}
            </FilterBlock>
          ) : null}
          <FilterBlock title={labels.availability}>
            <Chip active={filters.isAvailable === undefined} label={labels.all} onPress={() => onChange({ isAvailable: undefined })} />
            <Chip active={filters.isAvailable === true} label={labels.available} onPress={() => onChange({ isAvailable: true })} />
            <Chip active={filters.isAvailable === false} label={labels.unavailable} onPress={() => onChange({ isAvailable: false })} />
          </FilterBlock>
          <View style={styles.priceBlock}>
            <Text style={styles.blockTitle}>{labels.priceRange}</Text>
            <View style={[styles.priceRow, { flexDirection: rowDir }]}>
              <View style={styles.priceInput}>
                <Input label="" value={filters.priceMin} onChangeText={(v) => onChange({ priceMin: v })} keyboardType="decimal-pad" placeholder="Min" />
              </View>
              <View style={styles.priceInput}>
                <Input label="" value={filters.priceMax} onChangeText={(v) => onChange({ priceMax: v })} keyboardType="decimal-pad" placeholder="Max" />
              </View>
            </View>
          </View>
          <Pressable onPress={clear} style={[styles.clearBtn, { flexDirection: rowDir }]}>
            <MaterialCommunityIcons name="backup-restore" size={18} color={colors.primary} />
            <Text style={styles.clearText}>{labels.clear}</Text>
          </Pressable>
        </ScrollView>
      ) : null}
    </View>
  );
}

function FilterBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.block}>
      <Text style={styles.blockTitle}>{title}</Text>
      <View style={styles.chipRow}>{children}</View>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.gray100,
    marginBottom: spacing[3],
    overflow: "hidden",
  },
  header: { alignItems: "center", gap: 8, padding: spacing[3] },
  headerText: { ...typography.sm, fontWeight: "700", color: colors.gray800 },
  scroll: { paddingHorizontal: spacing[3], paddingBottom: spacing[3], gap: spacing[4] },
  block: { marginRight: spacing[4] },
  blockTitle: { ...typography.xs, fontWeight: "700", color: colors.gray600, marginBottom: 6 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, maxWidth: 320 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.gray200,
    backgroundColor: colors.white,
  },
  chipActive: { borderColor: colors.primary, backgroundColor: "#eff6ff" },
  chipText: { ...typography.sm, color: colors.gray700, fontWeight: "600" },
  chipTextActive: { color: colors.primaryDark },
  priceBlock: { minWidth: 200, maxWidth: 280 },
  priceRow: { gap: spacing[2], alignItems: "center", maxWidth: 260 },
  priceInput: { flex: 1, minWidth: 96, maxWidth: 120 },
  clearBtn: { alignItems: "center", gap: 6, alignSelf: "center", paddingVertical: 8 },
  clearText: { ...typography.sm, color: colors.primary, fontWeight: "700" },
});

/** Build API query params from filter state. */
export function roomsFilterToParams(
  filters: RoomsFilterState,
  ordering?: string
): Record<string, string | number | boolean | undefined> {
  const params: Record<string, string | number | boolean | undefined> = {};
  if (filters.status.length === 1) params.status = filters.status[0];
  else if (filters.status.length > 1) params.status = filters.status.join(",");
  if (filters.roomTypeIds.length === 1) params.room_type = String(filters.roomTypeIds[0]);
  else if (filters.roomTypeIds.length > 1) params.room_type = filters.roomTypeIds.join(",");
  if (filters.floor != null) params.floor_number = filters.floor;
  if (filters.isAvailable !== undefined) params.is_available = filters.isAvailable;
  const pmin = parseFloat(filters.priceMin);
  const pmax = parseFloat(filters.priceMax);
  if (Number.isFinite(pmin)) params.price_min = pmin;
  if (Number.isFinite(pmax)) params.price_max = pmax;
  if (ordering) params.ordering = ordering;
  return params;
}
