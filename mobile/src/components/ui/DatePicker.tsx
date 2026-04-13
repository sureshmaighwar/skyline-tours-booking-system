/**
 * Date picker: opens calendar modal on click. Stayline styling, min/max, clear display.
 * Web and native both use DatePickerModal for consistent UX.
 */
import React, { useState } from "react";

import { View, Text, Pressable, StyleSheet, I18nManager } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { format } from "date-fns";
import { useTranslation } from "react-i18next";

import { DatePickerModal } from "./DatePickerModal";
import { colors, spacing, typography, radius } from "./theme";

export interface DatePickerProps {
  value: Date | null;
  onChange: (date: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  minDate?: Date;
  maxDate?: Date;
  displayFormat?: string;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  /** If provided, pressing trigger calls this instead of opening modal (e.g. native DateTimePicker). */
  onPress?: () => void;
}

const defaultFormat = "MMM d, yyyy";

export function DatePicker({
  value,
  onChange,
  displayFormat = defaultFormat,
  label,
  placeholder,
  disabled = false,
  minimumDate,
  maximumDate,
  minDate,
  maxDate,
  onPress,
}: DatePickerProps) {
  const { t } = useTranslation();
  const [modalVisible, setModalVisible] = useState(false);
  const isRTL = I18nManager.isRTL;

  const min = minDate ?? minimumDate;
  const max = maxDate ?? maximumDate;
  const displayValue = value ? format(value, displayFormat) : (placeholder ?? t("ui.select_date"));

  const handleTriggerPress = () => {
    if (disabled) return;
    if (onPress) {
      onPress();
      return;
    }
    setModalVisible(true);
  };

  const handleSelect = (date: Date) => {
    onChange(date);
    setModalVisible(false);
  };

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text style={styles.label} accessibilityRole="text">
          {label}
        </Text>
      ) : null}
      <Pressable
        onPress={handleTriggerPress}
        disabled={disabled}
        style={[
          styles.trigger,
          disabled && styles.triggerDisabled,
          isRTL && styles.triggerRTL,
        ]}
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${displayValue}` : displayValue}
        accessibilityHint={t("ui.select_date")}
      >
        <Text style={[styles.triggerText, !value && styles.placeholder, isRTL && styles.triggerTextRTL]} numberOfLines={1}>
          {displayValue}
        </Text>
        <MaterialCommunityIcons
          name="calendar-month-outline"
          size={22}
          color={value ? colors.primary : colors.gray500}
          style={styles.triggerIcon}
        />
      </Pressable>

      <DatePickerModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onSelect={handleSelect}
        selectedDate={value}
        minDate={min}
        maxDate={max}
        title={label ?? t("ui.select_date")}
      />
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
    maxWidth: "100%",
  },
  triggerDisabled: {
    opacity: 0.6,
  },
  triggerRTL: {
    flexDirection: "row-reverse",
  },
  triggerText: {
    ...typography.base,
    color: colors.gray900,
    flex: 1,
    minWidth: 0,
    marginRight: spacing[2],
  },
  triggerTextRTL: {
    marginRight: 0,
    marginLeft: spacing[2],
  },
  triggerIcon: {
    flexShrink: 0,
  },
  placeholder: {
    color: colors.gray500,
  },
});

export default DatePicker;
