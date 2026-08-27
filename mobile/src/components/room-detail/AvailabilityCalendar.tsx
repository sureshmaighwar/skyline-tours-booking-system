/**
 * Availability calendar: month navigation, 90-day availability, status colors, price hint, mobile collapse.
 */
import React, { useMemo, useState } from "react";

import { View, Text, Pressable, I18nManager, StyleSheet, useWindowDimensions, Alert } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  format,
  addDays,
  isToday,
  startOfDay,
  addMonths,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  getDay,
  isSameMonth,
  isBefore,
  isAfter,
  differenceInCalendarDays,
} from "date-fns";
import { useTranslation } from "react-i18next";

import { colors } from "@/components/ui/theme";

import { formatCurrency } from "@/utils/currency";

export interface DayStatus {
  date: string;
  status: "available" | "booked" | "limited" | "unknown";
  price?: number;
}

export interface AvailabilityCalendarProps {
  days?: DayStatus[];
  /** True when the availability API failed or returned 404 — empty cells are not treated as “available”. */
  availabilityUnknown?: boolean;
  minStayNights?: number;
  /** When set with `onChangeRange`, taps update the booking bar (check-out is exclusive: morning you leave). */
  checkIn?: Date;
  checkOut?: Date;
  onChangeRange?: (checkIn: Date, checkOut: Date) => void;
}

/** Taps at least this many calendar days after checkout start a new stay (new check-in) instead of extending. */
const TAP_NEW_STAY_MIN_DAYS_AFTER_CHECKOUT = 6;

const CELL_SIZE = 42;
const DAYS_TO_SHOW = 90;
const WEEK_DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function AvailabilityCalendar({
  days = [],
  availabilityUnknown = false,
  minStayNights = 1,
  checkIn: checkInProp,
  checkOut: checkOutProp,
  onChangeRange,
}: AvailabilityCalendarProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const [isExpanded, setIsExpanded] = useState(true);
  const [monthOffset, setMonthOffset] = useState(0);
  const [activeDate, setActiveDate] = useState<string | null>(null);

  const dayMap = useMemo(() => {
    const m = new Map<string, DayStatus>();
    days.forEach((d) => m.set(d.date, d));
    return m;
  }, [days]);

  const dateList = useMemo(() => {
    const start = startOfDay(new Date());
    return Array.from({ length: DAYS_TO_SHOW }, (_, i) => addDays(start, i));
  }, []);

  const minDate = dateList[0];
  const maxDate = dateList[dateList.length - 1];
  const viewedMonth = addMonths(startOfMonth(minDate), monthOffset);
  const canGoPrev = viewedMonth > startOfMonth(minDate);
  const canGoNext = addMonths(viewedMonth, 1) <= startOfMonth(maxDate);

  const monthDates = useMemo(() => {
    const start = startOfMonth(viewedMonth);
    const end = endOfMonth(viewedMonth);
    return eachDayOfInterval({ start, end });
  }, [viewedMonth]);

  const leadingEmptyCells = getDay(startOfMonth(viewedMonth));

  const renderCalendarGrid = () => (
    <>
      <View style={[styles.navRow, isRTL && styles.navRowRTL]}>
        <Pressable
          onPress={() => canGoPrev && setMonthOffset((m) => m - 1)}
          style={[styles.navBtn, !canGoPrev && styles.navBtnDisabled]}
          disabled={!canGoPrev}
          accessibilityLabel={t("ui.previous_month")}
        >
          <MaterialCommunityIcons name="chevron-left" size={20} color={canGoPrev ? "${colors.primary}" : "#9ca3af"} />
        </Pressable>
        <Text style={styles.monthLabel}>{format(viewedMonth, "MMMM yyyy")}</Text>
        <Pressable
          onPress={() => canGoNext && setMonthOffset((m) => m + 1)}
          style={[styles.navBtn, !canGoNext && styles.navBtnDisabled]}
          disabled={!canGoNext}
          accessibilityLabel={t("ui.next_month")}
        >
          <MaterialCommunityIcons name="chevron-right" size={20} color={canGoNext ? colors.primary : colors.gray400} />
        </Pressable>
      </View>

      <View style={styles.weekHeader}>
        {WEEK_DAYS.map((d) => (
          <Text key={d} style={styles.weekHeaderText}>
            {d}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {Array.from({ length: leadingEmptyCells }).map((_, i) => (
          <View key={`empty-${i}`} style={[styles.cell, styles.cellEmpty]} />
        ))}
        {monthDates.map((d) => {
          const dateStr = format(d, "yyyy-MM-dd");
          const dayInfo = dayMap.get(dateStr);
          const status = dayInfo?.status ?? "available";
          const isTodayDate = isToday(d);
          const inRange = d >= minDate && d <= maxDate;
          const isBooked = status === "booked";
          const ci = checkInProp ? startOfDay(checkInProp) : null;
          const co = checkOutProp ? startOfDay(checkOutProp) : null;
          const d0 = startOfDay(d);
          const inBookingRange =
            onChangeRange &&
            ci &&
            co &&
            (isAfter(d0, ci) || d0.getTime() === ci.getTime()) &&
            isBefore(d0, co);
          const lastStayNight = co ? addDays(co, -1) : null;
          const isRangeEndNight =
            onChangeRange && lastStayNight && d0.getTime() === lastStayNight.getTime();
          const isRangeStart = onChangeRange && ci && d0.getTime() === ci.getTime();
          const isActive = !onChangeRange && activeDate === dateStr;
          const bg =
            status === "booked"
              ? styles.cellBooked
              : status === "limited"
              ? styles.cellLimited
              : status === "unknown"
              ? styles.cellUnknown
              : styles.cellAvailable;
          const minN = Math.max(1, minStayNights ?? 1);
          const handlePress = () => {
            if (!inRange) return;
            if (isBooked) {
              Alert.alert(t("rooms.booked_day_title"), t("rooms.booked_day_message"), [
                { text: t("common.close"), style: "cancel" },
              ]);
              return;
            }
            if (!onChangeRange) {
              setActiveDate((prev) => (prev === dateStr ? null : dateStr));
              return;
            }
            const tapped = startOfDay(d);
            if (!ci || !co) {
              onChangeRange(tapped, addDays(tapped, minN));
              return;
            }
            const co0 = startOfDay(co);

            if (!isAfter(tapped, ci) || tapped.getTime() === ci.getTime()) {
              onChangeRange(tapped, addDays(tapped, minN));
              return;
            }

            if (isAfter(tapped, co0)) {
              const gap = differenceInCalendarDays(tapped, co0);
              if (gap >= TAP_NEW_STAY_MIN_DAYS_AFTER_CHECKOUT) {
                onChangeRange(tapped, addDays(tapped, minN));
              } else {
                onChangeRange(ci, tapped);
              }
              return;
            }

            const earliestCheckoutMorning = addDays(ci, minN);
            if (!isBefore(tapped, earliestCheckoutMorning)) {
              onChangeRange(ci, tapped);
              return;
            }
            onChangeRange(tapped, addDays(tapped, minN));
          };
          return (
            <Pressable
              key={dateStr}
              disabled={!inRange}
              style={[
                styles.cell,
                bg,
                isTodayDate && styles.cellToday,
                !inRange && styles.cellDisabled,
                !isSameMonth(d, viewedMonth) && styles.cellDisabled,
                inBookingRange && styles.cellInRange,
                (isRangeStart || isRangeEndNight) && styles.cellRangeEdge,
                isActive && styles.cellSelected,
              ]}
              onPress={handlePress}
              accessibilityLabel={`Availability ${dateStr}`}
            >
              <Text style={styles.cellText}>{format(d, "d")}</Text>
              {isActive && dayInfo?.price != null && (
                <View style={styles.priceHint}>
                  <Text style={styles.priceHintText}>{formatCurrency(dayInfo.price)}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </>
  );

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <Pressable
        onPress={() => isMobile && setIsExpanded((v) => !v)}
        style={[styles.headerRow, isRTL && styles.headerRowRTL]}
      >
        <Text style={styles.title}>{t("rooms.availability")}</Text>
        {isMobile && (
          <MaterialCommunityIcons
            name={isExpanded ? "chevron-up" : "chevron-down"}
            size={22}
            color={colors.primary}
          />
        )}
      </Pressable>

      {(!isMobile || isExpanded) && (
        <>
          {renderCalendarGrid()}
          <View style={[styles.legend, isRTL && styles.legendRTL]}>
            <View style={[styles.legendItem, isRTL && styles.legendItemRTL]}>
              <View style={[styles.legendDot, styles.legendDotAvailable]} />
              <Text style={styles.legendText}>{t("rooms.available")}</Text>
            </View>
            <View style={[styles.legendItem, isRTL && styles.legendItemRTL]}>
              <View style={[styles.legendDot, styles.legendDotLimited]} />
              <Text style={styles.legendText}>{t("rooms.limited")}</Text>
            </View>
            <View style={[styles.legendItem, isRTL && styles.legendItemRTL]}>
              <View style={[styles.legendDot, styles.legendDotBooked]} />
              <Text style={styles.legendText}>{t("rooms.booked")}</Text>
            </View>
            {availabilityUnknown && (
              <View style={[styles.legendItem, isRTL && styles.legendItemRTL]}>
                <View style={[styles.legendDot, styles.legendDotUnknown]} />
                <Text style={styles.legendText}>{t("rooms.availability_unknown_legend")}</Text>
              </View>
            )}
          </View>
          {availabilityUnknown && <Text style={styles.dataHint}>{t("rooms.availability_data_hint")}</Text>}
          {minStayNights > 1 && (
            <Text style={styles.minStay}>
              {t("booking.min_stay")}: {minStayNights} {t("booking.nights")}
            </Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 24, paddingVertical: 24, paddingBottom: 32 },
  wrapRTL: { writingDirection: "rtl" },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  headerRowRTL: { flexDirection: "row-reverse" },
  title: { fontSize: 24, fontWeight: "700", color: "#111827" },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  navRowRTL: { flexDirection: "row-reverse" },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#eff6ff",
  },
  navBtnDisabled: { backgroundColor: "#f3f4f6" },
  monthLabel: { fontSize: 16, fontWeight: "700", color: colors.primary },
  weekHeader: { flexDirection: "row", marginBottom: 6 },
  weekHeaderText: { width: `${100 / 7}%`, textAlign: "center", fontSize: 12, color: "#6b7280", fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
    position: "relative",
  },
  cellEmpty: { backgroundColor: "transparent" },
  cellAvailable: { backgroundColor: "#dcfce7" },
  cellLimited: { backgroundColor: "#fef3c7" },
  cellBooked: { backgroundColor: "#fecaca" },
  cellUnknown: { backgroundColor: "#e5e7eb" },
  cellDisabled: { opacity: 0.35 },
  cellToday: { borderWidth: 2, borderColor: colors.primary },
  cellInRange: { borderWidth: 2, borderColor: "#3b82f6", backgroundColor: "#dbeafe" },
  cellRangeEdge: { borderWidth: 2, borderColor: "#1d4ed8" },
  cellSelected: { borderWidth: 2, borderColor: colors.primary, transform: [{ scale: 1.05 }] },
  cellText: { fontSize: 12, fontWeight: "700", color: "#374151" },
  priceHint: {
    position: "absolute",
    top: -24,
    backgroundColor: "#111827",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  priceHintText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  legend: { flexDirection: "row", gap: 16, marginTop: 16 },
  legendRTL: { flexDirection: "row-reverse" },
  legendItem: { flexDirection: "row", alignItems: "center" },
  legendItemRTL: { flexDirection: "row-reverse" },
  legendDot: { width: 12, height: 12, borderRadius: 6, marginRight: 6 },
  legendDotAvailable: { backgroundColor: "#22c55e" },
  legendDotLimited: { backgroundColor: "#eab308" },
  legendDotBooked: { backgroundColor: "#ef4444" },
  legendDotUnknown: { backgroundColor: "#9ca3af" },
  legendText: { fontSize: 12, color: "#6b7280" },
  dataHint: { fontSize: 12, color: "#6b7280", marginTop: 10, lineHeight: 18 },
  minStay: { fontSize: 12, color: "#6b7280", marginTop: 8 },
});
