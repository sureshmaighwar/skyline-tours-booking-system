/**
 * Date range picker: check-in and check-out with validation, nights display.
 * Ensures check-out > check-in and optional minimum nights.
 */
import React, { useMemo } from "react";

import { View, Text, StyleSheet, I18nManager } from "react-native";

import { addDays } from "date-fns";
import { useTranslation } from "react-i18next";

import { getNights } from "@/utils/date";

import { DatePicker } from "./DatePicker";
import { colors } from "./theme";

export interface DateRangePickerProps {
  checkIn: Date | null;
  checkOut: Date | null;
  onChangeCheckIn: (date: Date) => void;
  onChangeCheckOut: (date: Date) => void;
  minDate?: Date;
  maxDate?: Date;
  minNights?: number;
  /** If set, when check-in changes and check-out is before new check-in + minNights, adjust check-out. */
  autoAdjustCheckOut?: boolean;
  labelCheckIn?: string;
  labelCheckOut?: string;
  placeholderCheckIn?: string;
  placeholderCheckOut?: string;
  disabled?: boolean;
  showNights?: boolean;
}

export function DateRangePicker({
  checkIn,
  checkOut,
  onChangeCheckIn,
  onChangeCheckOut,
  minDate,
  maxDate,
  minNights = 1,
  autoAdjustCheckOut = true,
  labelCheckIn,
  labelCheckOut,
  placeholderCheckIn,
  placeholderCheckOut,
  disabled = false,
  showNights = true,
}: DateRangePickerProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;

  const nights = useMemo(() => {
    if (!checkIn || !checkOut) return 0;
    return Math.max(0, getNights(checkIn, checkOut));
  }, [checkIn, checkOut]);

  const checkOutMin = useMemo(() => {
    if (!checkIn) return minDate;
    const minOut = addDays(checkIn, minNights);
    if (minDate && minOut < minDate) return minDate;
    return minOut;
  }, [checkIn, minNights, minDate]);

  const handleCheckInChange = (date: Date) => {
    onChangeCheckIn(date);
    if (autoAdjustCheckOut && checkOut) {
      const minOut = addDays(date, minNights);
      if (checkOut <= date || checkOut < minOut) {
        onChangeCheckOut(minOut);
      }
    }
  };

  const validationError = useMemo(() => {
    if (!checkIn || !checkOut) return null;
    if (checkOut <= checkIn) return t("booking.check_out_after_check_in");
    if (minNights > 0 && nights < minNights)
      return t("booking.min_nights", { count: minNights }) as string;
    return null;
  }, [checkIn, checkOut, minNights, nights, t]);

  return (
    <View style={styles.wrap}>
      <DatePicker
        label={labelCheckIn ?? t("booking.check_in")}
        placeholder={placeholderCheckIn}
        value={checkIn}
        onChange={handleCheckInChange}
        minDate={minDate}
        maxDate={maxDate}
        disabled={disabled}
      />
      <DatePicker
        label={labelCheckOut ?? t("booking.check_out")}
        placeholder={placeholderCheckOut}
        value={checkOut}
        onChange={onChangeCheckOut}
        minDate={checkOutMin ?? checkIn ?? undefined}
        maxDate={maxDate}
        disabled={disabled}
      />
      {showNights && (checkIn || checkOut) && (
        <Text style={styles.nights}>
          {nights} {t("booking.nights")}
        </Text>
      )}
      {validationError ? (
        <Text style={styles.error}>{validationError}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 8,
  },
  nights: {
    fontSize: 14,
    color: "#6b7280",
    marginTop: -8,
    marginBottom: 8,
  },
  error: {
    fontSize: 12,
    color: colors.error,
    marginTop: 4,
    marginBottom: 8,
  },
});

export default DateRangePicker;
