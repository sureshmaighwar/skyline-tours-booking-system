import React, { useState, useEffect, useRef, useCallback } from "react";
import { View, TextInput, Pressable, Text, StyleSheet, I18nManager } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { colors, radius, spacing, typography, shadows } from "@/components/ui/theme";

export interface ReservationsSearchBarProps {
  value: string;
  onDebouncedChange: (q: string) => void;
  onOpenAdvanced: () => void;
  placeholder: string;
  debounceMs?: number;
}

export function ReservationsSearchBar({
  value,
  onDebouncedChange,
  onOpenAdvanced,
  placeholder,
  debounceMs = 300,
}: ReservationsSearchBarProps) {
  const [local, setLocal] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rtl = I18nManager.isRTL;

  useEffect(() => {
    setLocal(value);
  }, [value]);

  const flush = useCallback(
    (q: string) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => onDebouncedChange(q), debounceMs);
    },
    [onDebouncedChange, debounceMs]
  );

  const clear = () => {
    setLocal("");
    if (timer.current) clearTimeout(timer.current);
    onDebouncedChange("");
  };

  return (
    <View style={[styles.row, rtl && styles.rowRtl]}>
      <View style={[styles.inputShell, rtl && styles.inputShellRtl]}>
        <MaterialCommunityIcons
          name="magnify"
          size={22}
          color={colors.gray500}
          style={rtl ? styles.iconRight : styles.iconLeft}
        />
        <TextInput
          value={local}
          onChangeText={(t) => {
            setLocal(t);
            flush(t);
          }}
          placeholder={placeholder}
          placeholderTextColor={colors.gray500}
          style={[styles.input, rtl && styles.inputRtl]}
          accessibilityRole="search"
          returnKeyType="search"
        />
        {local.length > 0 ? (
          <Pressable onPress={clear} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear">
            <MaterialCommunityIcons name="close-circle" size={22} color={colors.gray400} />
          </Pressable>
        ) : null}
        <Pressable onPress={onOpenAdvanced} hitSlop={8} style={styles.filterBtn} accessibilityRole="button">
          <MaterialCommunityIcons name="filter-variant" size={22} color={colors.primary} />
        </Pressable>
      </View>
    </View>
  );
}

const HEIGHT = 48;

const styles = StyleSheet.create({
  row: { marginBottom: spacing[3] },
  rowRtl: { flexDirection: "row-reverse" },
  inputShell: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: HEIGHT,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingHorizontal: spacing[3],
    gap: spacing[2],
    ...shadows.sm,
  },
  inputShellRtl: { flexDirection: "row-reverse" },
  iconLeft: { marginRight: 0 },
  iconRight: { marginLeft: 0 },
  input: {
    flex: 1,
    ...typography.base,
    color: colors.gray900,
    paddingVertical: spacing[2],
    minHeight: HEIGHT - 2,
  },
  inputRtl: { textAlign: "right" },
  filterBtn: { padding: spacing[1] },
});
