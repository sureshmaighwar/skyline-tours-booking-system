import React, { useState } from "react";
import { View, Text, Pressable, StyleSheet, Modal, TextInput, Platform } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { Button } from "@/components/ui";
import { colors, radius, spacing, typography, shadows } from "@/components/ui/theme";

export interface RoomBulkActionBarProps {
  selectedCount: number;
  rowDir: "row" | "row-reverse";
  roomTypes: { id: number; type?: string; name?: string }[];
  onClear: () => void;
  onSetStatus: (status: "available" | "maintenance" | "booked") => void;
  onSetPrice: (price: string) => void;
  onDeactivate: () => void;
  onActivate: () => void;
  onAssignType: (roomTypeId: number) => void;
  onDelete: (hard: boolean) => void;
  busy?: boolean;
  labels: {
    selected: string;
    clear: string;
    setAvailable: string;
    setMaintenance: string;
    deactivate: string;
    activate: string;
    setPrice: string;
    assignType: string;
    delete: string;
    pricePrompt: string;
    typePrompt: string;
    confirm: string;
    cancel: string;
  };
}

export function RoomBulkActionBar({
  selectedCount,
  rowDir,
  roomTypes,
  onClear,
  onSetStatus,
  onSetPrice,
  onDeactivate,
  onActivate,
  onAssignType,
  onDelete,
  busy,
  labels,
}: RoomBulkActionBarProps) {
  const [priceOpen, setPriceOpen] = useState(false);
  const [priceVal, setPriceVal] = useState("");
  const [typeOpen, setTypeOpen] = useState(false);

  if (selectedCount <= 0) return null;

  return (
    <>
      <View style={[styles.bar, { flexDirection: rowDir }, Platform.OS === "web" ? styles.barWeb : null]}>
        <Text style={styles.count}>{labels.selected.replace("{count}", String(selectedCount))}</Text>
        <View style={[styles.actions, { flexDirection: rowDir }]}>
          <MiniBtn icon="check-circle-outline" label={labels.setAvailable} onPress={() => onSetStatus("available")} disabled={busy} />
          <MiniBtn icon="wrench-outline" label={labels.setMaintenance} onPress={() => onSetStatus("maintenance")} disabled={busy} />
          <MiniBtn icon="currency-usd" label={labels.setPrice} onPress={() => setPriceOpen(true)} disabled={busy} />
          <MiniBtn icon="eye-off-outline" label={labels.deactivate} onPress={onDeactivate} disabled={busy} />
          <MiniBtn icon="eye-outline" label={labels.activate} onPress={onActivate} disabled={busy} />
          <MiniBtn icon="tag-outline" label={labels.assignType} onPress={() => setTypeOpen(true)} disabled={busy} />
          <MiniBtn icon="delete-outline" label={labels.delete} onPress={() => onDelete(false)} danger disabled={busy} />
          <Pressable onPress={onClear} style={styles.clearBtn}>
            <Text style={styles.clearText}>{labels.clear}</Text>
          </Pressable>
        </View>
      </View>

      <Modal visible={priceOpen} transparent animationType="fade" onRequestClose={() => setPriceOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{labels.pricePrompt}</Text>
            <TextInput
              value={priceVal}
              onChangeText={setPriceVal}
              keyboardType="decimal-pad"
              style={styles.input}
              placeholder="25.00"
            />
            <View style={[styles.modalActions, { flexDirection: rowDir }]}>
              <Button title={labels.cancel} variant="outline" onPress={() => setPriceOpen(false)} />
              <Button
                title={labels.confirm}
                onPress={() => {
                  setPriceOpen(false);
                  onSetPrice(priceVal);
                  setPriceVal("");
                }}
              />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={typeOpen} transparent animationType="fade" onRequestClose={() => setTypeOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{labels.typePrompt}</Text>
            {roomTypes.map((rt) => (
              <Pressable
                key={rt.id}
                style={styles.typeRow}
                onPress={() => {
                  setTypeOpen(false);
                  onAssignType(rt.id);
                }}
              >
                <Text style={styles.typeRowText}>{rt.type ?? rt.name ?? `#${rt.id}`}</Text>
              </Pressable>
            ))}
            <Button title={labels.cancel} variant="outline" onPress={() => setTypeOpen(false)} />
          </View>
        </View>
      </Modal>
    </>
  );
}

function MiniBtn({
  icon,
  label,
  onPress,
  danger,
  disabled,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.mini, danger && styles.miniDanger, pressed && styles.miniPressed, disabled && styles.miniDisabled]}
      accessibilityLabel={label}
    >
      <MaterialCommunityIcons name={icon} size={16} color={danger ? colors.error : colors.primaryDark} />
      <Text style={[styles.miniText, danger && styles.miniTextDanger]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: spacing[3],
    right: spacing[3],
    bottom: spacing[4],
    padding: spacing[3],
    borderRadius: radius.lg,
    backgroundColor: colors.gray900,
    alignItems: "center",
    gap: spacing[2],
    ...shadows.lg,
    zIndex: 20,
  },
  barWeb: { maxWidth: 960, alignSelf: "center" },
  count: { ...typography.sm, fontWeight: "700", color: colors.white },
  actions: { flexWrap: "wrap", gap: 8, justifyContent: "center" },
  mini: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  miniDanger: { backgroundColor: "rgba(254,226,226,0.15)" },
  miniPressed: { opacity: 0.85 },
  miniDisabled: { opacity: 0.45 },
  miniText: { ...typography.xs, fontWeight: "600", color: colors.white, maxWidth: 88 },
  miniTextDanger: { color: "#fecaca" },
  clearBtn: { paddingHorizontal: 8, paddingVertical: 6 },
  clearText: { ...typography.xs, color: colors.gray300, fontWeight: "600" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: spacing[4] },
  modalCard: { backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing[4], gap: spacing[3] },
  modalTitle: { ...typography.base, fontWeight: "700", color: colors.gray900 },
  input: {
    borderWidth: 1,
    borderColor: colors.gray200,
    borderRadius: radius.md,
    padding: spacing[3],
    ...typography.base,
  },
  modalActions: { gap: spacing[2], justifyContent: "flex-end" },
  typeRow: { paddingVertical: spacing[3], borderBottomWidth: 1, borderBottomColor: colors.gray100 },
  typeRowText: { ...typography.sm, color: colors.gray800 },
});
