import React from "react";
import { View, Text, StyleSheet, I18nManager } from "react-native";

import { Button } from "@/components/ui";
import { colors, radius, spacing, typography } from "@/components/ui/theme";

export interface ReservationsBulkBarProps {
  count: number;
  onExportSelected: () => void;
  onConfirmSelected: () => void;
  onCancelSelected: () => void;
  onClearSelection: () => void;
  busy: boolean;
  labelFor: (key: string, def: string) => string;
}

export function ReservationsBulkBar({
  count,
  onExportSelected,
  onConfirmSelected,
  onCancelSelected,
  onClearSelection,
  busy,
  labelFor,
}: ReservationsBulkBarProps) {
  const rtl = I18nManager.isRTL;
  if (count < 1) return null;
  return (
    <View style={[styles.bar, { flexDirection: rtl ? "row-reverse" : "row" }]}>
      <Text style={styles.count}>
        {count} {labelFor("reservations.selected", "selected")}
      </Text>
      <View style={[styles.actions, { flexDirection: rtl ? "row-reverse" : "row" }]}>
        <Button title={labelFor("reservations.bulk_export", "Export")} variant="outline" size="sm" onPress={onExportSelected} disabled={busy} />
        <Button title={labelFor("reservations.bulk_confirm", "Confirm")} size="sm" onPress={onConfirmSelected} disabled={busy} />
        <Button
          title={labelFor("reservations.bulk_cancel", "Cancel")}
          variant="danger"
          size="sm"
          onPress={onCancelSelected}
          disabled={busy}
        />
        <Button title={labelFor("reservations.clear_sel", "Clear")} variant="outline" size="sm" onPress={onClearSelection} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
    padding: spacing[3],
    backgroundColor: "#eff6ff",
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.secondaryLight,
    marginBottom: spacing[3],
  },
  count: { ...typography.sm, fontWeight: "700", color: colors.primary },
  actions: { flexWrap: "wrap", gap: spacing[2], alignItems: "center" },
});
