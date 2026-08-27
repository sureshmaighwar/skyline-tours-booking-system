import React, { useState } from "react";
import { View, Text, Modal, Pressable, StyleSheet, ScrollView } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { Button } from "@/components/ui";
import { colors, radius, spacing, typography } from "@/components/ui/theme";

export interface ExportReservationsModalProps {
  visible: boolean;
  onClose: () => void;
  onExport: (format: "csv" | "excel") => void;
  labelFor: (key: string, def: string) => string;
}

export function ExportReservationsModal({ visible, onClose, onExport, labelFor }: ExportReservationsModalProps) {
  const [format, setFormat] = useState<"csv" | "excel">("csv");

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>{labelFor("reservations.export_title", "Export")}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <MaterialCommunityIcons name="close" size={24} color={colors.gray700} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body}>
            <Text style={styles.label}>{labelFor("reservations.export_format", "Format")}</Text>
            <View style={styles.row}>
              <Pressable
                onPress={() => setFormat("csv")}
                style={[styles.opt, format === "csv" && styles.optOn]}
                accessibilityRole="radio"
                accessibilityState={{ selected: format === "csv" }}
              >
                <MaterialCommunityIcons name="file-delimited-outline" size={22} color={colors.primary} />
                <Text style={styles.optText}>CSV</Text>
              </Pressable>
              <Pressable
                onPress={() => setFormat("excel")}
                style={[styles.opt, format === "excel" && styles.optOn]}
                accessibilityRole="radio"
                accessibilityState={{ selected: format === "excel" }}
              >
                <MaterialCommunityIcons name="microsoft-excel" size={22} color={colors.success} />
                <Text style={styles.optText}>Excel</Text>
              </Pressable>
            </View>
            <Text style={styles.hint}>
              {labelFor(
                "reservations.export_hint",
                "Uses current filters and search. PDF is available from Reports, not this endpoint."
              )}
            </Text>
            <View style={styles.actions}>
              <Button title={labelFor("common.cancel", "Cancel")} variant="outline" onPress={onClose} />
              <Button
                title={labelFor("reservations.export_run", "Export")}
                onPress={() => {
                  onExport(format);
                  onClose();
                }}
              />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: spacing[4] },
  card: { backgroundColor: colors.white, borderRadius: radius.xl, maxWidth: 420, alignSelf: "center", width: "100%" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { ...typography.lg, fontWeight: "700", color: colors.gray900 },
  body: { padding: spacing[4] },
  label: { ...typography.sm, fontWeight: "700", marginBottom: spacing[2] },
  row: { flexDirection: "row", gap: spacing[3], marginBottom: spacing[3] },
  opt: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing[2],
    padding: spacing[3],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optOn: { borderColor: colors.primary, backgroundColor: "#eff6ff" },
  optText: { ...typography.sm, fontWeight: "700", color: colors.gray900 },
  hint: { ...typography.xs, color: colors.gray600, marginBottom: spacing[4] },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing[2] },
});
