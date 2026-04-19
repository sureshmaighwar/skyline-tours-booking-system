import React from "react";
import { View, StyleSheet, useWindowDimensions } from "react-native";

import { SourceFilter } from "@/components/admin/reservations/SourceFilter";
import { StatusFilter } from "@/components/admin/reservations/StatusFilter";
import { colors, radius, spacing, shadows } from "@/components/ui/theme";
import type {
  ReservationListFilterState,
  ReservationStatusFilter,
  SourceFilterValue,
} from "@/types/adminReservations";

export interface ReservationsFiltersPanelProps {
  filters: Pick<ReservationListFilterState, "status" | "source">;
  onStatus: (v: ReservationStatusFilter) => void;
  onSource: (v: SourceFilterValue) => void;
  labelFor: (key: string, def: string) => string;
}

/** Expert-style filter shell: one card, wrap chips on wide screens, less “pill highway”. */
export function ReservationsFiltersPanel({ filters, onStatus, onSource, labelFor }: ReservationsFiltersPanelProps) {
  const { width } = useWindowDimensions();
  const wide = width >= 720;
  const chipLayout = wide ? ("wrap" as const) : ("scroll" as const);

  return (
    <View style={styles.panel}>
      <View style={wide ? styles.twoCol : styles.oneCol}>
        <View style={wide ? styles.col : undefined}>
          <StatusFilter value={filters.status} onChange={onStatus} labelFor={labelFor} chipLayout={chipLayout} />
        </View>
        <View style={wide ? styles.col : undefined}>
          <SourceFilter value={filters.source} onChange={onSource} labelFor={labelFor} chipLayout={chipLayout} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing[3],
    marginBottom: spacing[3],
    ...shadows.sm,
  },
  twoCol: {
    flexDirection: "row",
    gap: spacing[4],
    alignItems: "flex-start",
  },
  oneCol: { gap: 0 },
  col: { flex: 1, minWidth: 0 },
});
