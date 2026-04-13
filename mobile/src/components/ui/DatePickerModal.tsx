/**
 * Calendar modal for date selection: grid, month navigation, min/max, selected/today.
 * Used by DatePicker on web and native. Stayline branding, accessible.
 */
import React, { useMemo, useState } from "react";

import {
  View,
  Text,
  Pressable,
  Modal,
  StyleSheet,
  I18nManager,
  Platform,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  isBefore,
  startOfDay,
  addDays,
  getDay,
} from "date-fns";
import { useTranslation } from "react-i18next";

import { colors, spacing, typography, radius } from "./theme";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface DatePickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (date: Date) => void;
  selectedDate: Date | null;
  minDate?: Date;
  maxDate?: Date;
  title?: string;
}

export function DatePickerModal({
  visible,
  onClose,
  onSelect,
  selectedDate,
  minDate,
  maxDate,
  title,
}: DatePickerModalProps) {
  const { t } = useTranslation();
  const [month, setMonth] = useState(() => selectedDate || new Date());
  const isRTL = I18nManager.isRTL;

  const minDay = minDate ? startOfDay(minDate) : null;
  const maxDay = maxDate ? startOfDay(maxDate) : null;

  const calendarDays = useMemo(() => {
    const start = startOfMonth(month);
    const end = endOfMonth(month);
    const days = eachDayOfInterval({ start, end });
    const firstDow = getDay(start);
    const padStart = Array.from({ length: firstDow }, (_, i) =>
      addDays(start, -firstDow + i)
    );
    const soFar = padStart.length + days.length;
    const padEndLen = (7 - (soFar % 7)) % 7;
    const padEnd = Array.from({ length: padEndLen }, (_, i) =>
      addDays(end, i + 1)
    );
    return [...padStart, ...days, ...padEnd];
  }, [month]);

  const canPrev = useMemo(() => {
    if (!minDay) return true;
    const prevMonth = subMonths(month, 1);
    return endOfMonth(prevMonth) >= minDay || prevMonth >= minDay;
  }, [month, minDay]);

  const canNext = useMemo(() => {
    if (!maxDay) return true;
    const nextMonth = addMonths(month, 1);
    return startOfMonth(nextMonth) <= maxDay;
  }, [month, maxDay]);

  const handleSelect = (d: Date) => {
    if (!isSameMonth(d, month)) return;
    if (minDay && isBefore(d, minDay)) return;
    if (maxDay && isBefore(maxDay, d)) return;
    onSelect(startOfDay(d));
    onClose();
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      accessibilityViewIsModal
      accessibilityLabel={title ?? t("ui.select_date")}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.panel} onPress={(e) => e.stopPropagation()}>
          <View style={[styles.header, isRTL && styles.headerRTL]}>
            {title ? (
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
            ) : (
              <Text style={styles.title}>{t("ui.select_date")}</Text>
            )}
            <Pressable
              onPress={onClose}
              hitSlop={12}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel={t("ui.close_modal")}
            >
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          <View style={[styles.monthNav, isRTL && styles.monthNavRTL]}>
            <Pressable
              onPress={() => canPrev && setMonth((m) => subMonths(m, 1))}
              disabled={!canPrev}
              style={[styles.navBtn, !canPrev && styles.navBtnDisabled]}
              accessibilityLabel={t("ui.previous_month")}
            >
              <MaterialCommunityIcons
                name={isRTL ? "chevron-right" : "chevron-left"}
                size={24}
                color={canPrev ? colors.primary : colors.gray400}
              />
            </Pressable>
            <Text style={styles.monthLabel}>{format(month, "MMMM yyyy")}</Text>
            <Pressable
              onPress={() => canNext && setMonth((m) => addMonths(m, 1))}
              disabled={!canNext}
              style={[styles.navBtn, !canNext && styles.navBtnDisabled]}
              accessibilityLabel={t("ui.next_month")}
            >
              <MaterialCommunityIcons
                name={isRTL ? "chevron-left" : "chevron-right"}
                size={24}
                color={canNext ? colors.primary : colors.gray400}
              />
            </Pressable>
          </View>

          <View style={[styles.weekRow, isRTL && styles.weekRowRTL]}>
            {WEEKDAYS.map((day) => (
              <Text key={day} style={styles.weekday}>
                {day}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {calendarDays.map((d, i) => {
              const inMonth = isSameMonth(d, month);
              const selected = selectedDate ? isSameDay(d, selectedDate) : false;
              const today = isSameDay(d, new Date());
              const disabled =
                !inMonth ||
                (minDay && isBefore(d, minDay)) ||
                (maxDay && isBefore(maxDay, d));
              return (
                <Pressable
                  key={d.getTime()}
                  onPress={() => !disabled && handleSelect(d)}
                  disabled={disabled}
                  style={[
                    styles.day,
                    !inMonth && styles.dayOther,
                    selected && styles.daySelected,
                    today && !selected && styles.dayToday,
                    disabled && styles.dayDisabled,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={format(d, "PPP")}
                  accessibilityState={{ selected, disabled: !!disabled }}
                >
                  <Text
                    style={[
                      styles.dayText,
                      !inMonth && styles.dayTextOther,
                      selected && styles.dayTextSelected,
                      today && !selected && styles.dayTextToday,
                      disabled && styles.dayTextDisabled,
                    ]}
                  >
                    {format(d, "d")}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: spacing[4],
  },
  panel: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    minWidth: Platform.OS === "web" ? 320 : 300,
    maxWidth: 360,
    paddingBottom: spacing[4],
    ...(Platform.OS === "web"
      ? { boxShadow: "0 4px 20px rgba(0,0,0,0.15)" }
      : {}),
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.gray200,
  },
  headerRTL: {
    flexDirection: "row-reverse",
  },
  title: {
    ...typography.lg,
    fontWeight: "600",
    color: colors.gray900,
    flex: 1,
  },
  closeBtn: {
    padding: spacing[2],
  },
  closeText: {
    fontSize: 20,
    color: colors.gray600,
  },
  monthNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
  monthNavRTL: {
    flexDirection: "row-reverse",
  },
  navBtn: {
    padding: spacing[2],
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  navBtnDisabled: {
    opacity: 0.5,
  },
  monthLabel: {
    ...typography.base,
    fontWeight: "600",
    color: colors.gray900,
  },
  weekRow: {
    flexDirection: "row",
    paddingHorizontal: spacing[2],
    marginBottom: spacing[1],
  },
  weekRowRTL: {
    flexDirection: "row-reverse",
  },
  weekday: {
    flex: 1,
    textAlign: "center",
    ...typography.xs,
    fontWeight: "600",
    color: colors.gray500,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: spacing[2],
  },
  day: {
    width: "14.28%",
    aspectRatio: 1,
    maxWidth: 44,
    maxHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    margin: 2,
    borderRadius: radius.full,
  },
  dayOther: {
    opacity: 0.35,
  },
  daySelected: {
    backgroundColor: colors.primary,
  },
  dayToday: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  dayDisabled: {
    opacity: 0.4,
  },
  dayText: {
    ...typography.sm,
    color: colors.gray900,
  },
  dayTextOther: {
    color: colors.gray500,
  },
  dayTextSelected: {
    color: colors.white,
    fontWeight: "600",
  },
  dayTextToday: {
    color: colors.primary,
    fontWeight: "600",
  },
  dayTextDisabled: {
    color: colors.gray400,
  },
});

export default DatePickerModal;
