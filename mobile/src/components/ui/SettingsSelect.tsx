/**
 * Modal select for settings: matches app theme (no native <select> look on web).
 */
import React, { useMemo, useState } from "react";

import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Modal,
  Platform,
  ScrollView,
  I18nManager,
  type ViewStyle,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { colors, spacing, radius, shadows, typography } from "@/components/ui/theme";

export type SettingsSelectOption = { label: string; value: string };

type Props = {
  title: string;
  value: string;
  options: SettingsSelectOption[];
  onValueChange: (value: string) => void;
  accessibilityLabel?: string;
};

export function SettingsSelect({ title, value, options, onValueChange, accessibilityLabel }: Props) {
  const [open, setOpen] = useState(false);
  const isRTL = I18nManager.isRTL;

  const displayLabel = useMemo(() => {
    const hit = options.find((o) => o.value === value);
    return hit?.label ?? value;
  }, [options, value]);

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.trigger,
          pressed && styles.triggerPressed,
          Platform.OS === "web" && styles.cursorPointer,
        ]}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityState={{ expanded: open }}
      >
        <Text style={[styles.triggerText, isRTL && styles.rtlText]} numberOfLines={1}>
          {displayLabel}
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={22} color={colors.gray600} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close">
          <View style={[styles.sheet, isRTL && styles.sheetRtl]} onStartShouldSetResponder={() => true}>
            <View style={styles.sheetInner}>
              <Text style={[styles.sheetTitle, isRTL && styles.rtlText]}>{title}</Text>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
              >
                {options.map((o, index) => {
                  const selected = o.value === value;
                  return (
                    <Pressable
                      key={o.value}
                      onPress={() => {
                        onValueChange(o.value);
                        setOpen(false);
                      }}
                      style={({ pressed }) => [
                        styles.option,
                        index > 0 && styles.optionBorder,
                        selected && styles.optionSelected,
                        pressed && styles.optionPressed,
                      ]}
                      accessibilityRole="menuitem"
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={[styles.optionLabel, selected && styles.optionLabelSelected, isRTL && styles.rtlText]}
                        numberOfLines={2}
                      >
                        {o.label}
                      </Text>
                      {selected ? (
                        <MaterialCommunityIcons name="check-circle" size={22} color={colors.primary} />
                      ) : (
                        <View style={styles.radioOff} />
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%" },
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 52,
    paddingHorizontal: spacing[4],
    paddingVertical: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.lg,
    gap: 12,
  },
  triggerPressed: { backgroundColor: colors.gray50 },
  triggerText: {
    ...typography.base,
    flex: 1,
    fontWeight: "600",
    color: colors.gray900,
  },
  rtlText: { writingDirection: "rtl", textAlign: "right" },
  cursorPointer: Platform.OS === "web" ? ({ cursor: "pointer" } as object) : {},
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: spacing[5],
    ...(Platform.OS === "web"
      ? ({
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: "100%",
          height: "100%",
          minHeight: "100vh",
        } as unknown as ViewStyle)
      : {}),
  },
  sheet: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "75%",
  },
  sheetRtl: {},
  sheetInner: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    overflow: "hidden",
    ...shadows.lg,
    ...(Platform.OS === "web"
      ? ({ boxShadow: "0 24px 48px rgba(30, 58, 138, 0.18)" } as object)
      : {}),
  },
  sheetTitle: {
    ...typography.sm,
    fontWeight: "800",
    color: colors.gray900,
    paddingHorizontal: spacing[5],
    paddingTop: spacing[5],
    paddingBottom: spacing[2],
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  scroll: { maxHeight: 360 },
  scrollContent: { paddingBottom: spacing[3] },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: spacing[5],
    gap: 12,
  },
  optionBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  optionSelected: { backgroundColor: colors.primaryLight + "14" },
  optionPressed: { backgroundColor: colors.gray100 },
  optionLabel: {
    ...typography.base,
    flex: 1,
    color: colors.gray800,
    fontWeight: "500",
  },
  optionLabelSelected: { color: colors.primaryDark, fontWeight: "700" },
  radioOff: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.gray300,
  },
});
