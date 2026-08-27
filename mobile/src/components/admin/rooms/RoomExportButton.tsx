import React, { useState } from "react";
import { Pressable, Text, ActivityIndicator, StyleSheet } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { colors, radius, spacing, typography } from "@/components/ui/theme";
import { exportAdminRooms, type AdminRoomsParams } from "@/services/admin.service";
import { getErrorMessage } from "@/utils/errorHandler";

export interface RoomExportButtonProps {
  filters: AdminRoomsParams;
  label: string;
  onError: (message: string) => void;
}

export function RoomExportButton({ filters, label, onError }: RoomExportButtonProps) {
  const [busy, setBusy] = useState(false);

  const onPress = async () => {
    setBusy(true);
    try {
      await exportAdminRooms(filters);
    } catch (e) {
      onError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [styles.btn, pressed && styles.btnPressed, busy && styles.btnDisabled]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {busy ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <MaterialCommunityIcons name="download-outline" size={18} color={colors.primary} />
      )}
      <Text style={styles.btnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.gray200,
    backgroundColor: colors.white,
  },
  btnPressed: { opacity: 0.88 },
  btnDisabled: { opacity: 0.6 },
  btnText: { ...typography.sm, fontWeight: "700", color: colors.primaryDark },
});
