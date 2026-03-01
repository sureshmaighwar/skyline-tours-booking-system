/**
 * Date picker with min/max, formatted display, calendar icon.
 * Trigger only; parent should open native picker (e.g. @react-native-community/datetimepicker) on press.
 */
import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { format } from "date-fns";
import { colors, spacing, typography, radius } from "./theme";

export interface DatePickerProps {
  value: Date;
  onChange: (date: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  displayFormat?: string;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  /** When set, pressing the trigger calls this instead of onChange (e.g. to open native picker). */
  onPress?: () => void;
}

const defaultFormat = "MMM d, yyyy";

export function DatePicker({
  value,
  onChange,
  displayFormat = defaultFormat,
  label,
  placeholder = "Select date",
  disabled = false,
  onPress,
}: DatePickerProps) {
  const displayValue = value ? format(value, displayFormat) : placeholder;

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text style={styles.label} accessibilityRole="text">
          {label}
        </Text>
      ) : null}
      <Pressable
        onPress={() => {
          if (disabled) return;
          if (onPress) {
            onPress();
            return;
          }
          const d = value || new Date();
          onChange(d);
        }}
        disabled={disabled}
        style={[styles.trigger, disabled && styles.triggerDisabled]}
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${displayValue}` : displayValue}
        accessibilityHint="Opens date picker"
      >
        <Text style={[styles.triggerText, !value && styles.placeholder]}>
          {displayValue}
        </Text>
        <Text style={styles.calendarIcon}>📅</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing[4],
  },
  label: {
    ...typography.sm,
    fontWeight: "500",
    color: colors.gray700,
    marginBottom: spacing[1],
  },
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: colors.gray300,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    minHeight: 48,
  },
  triggerDisabled: {
    opacity: 0.6,
  },
  triggerText: {
    ...typography.base,
    color: colors.gray900,
  },
  placeholder: {
    color: colors.gray500,
  },
  calendarIcon: {
    fontSize: 20,
  },
});

export default DatePicker;
