/**
 * Availability calendar: title 24px, next 90 days, available/booked/limited/today. Month nav optional.
 */
import React, { useMemo } from "react";
import { View, Text, ScrollView, I18nManager, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { format, addDays, isToday, startOfDay } from "date-fns";

export interface DayStatus {
  date: string;
  status: "available" | "booked" | "limited";
  price?: number;
}

export interface AvailabilityCalendarProps {
  days?: DayStatus[];
  minStayNights?: number;
}

const CELL_SIZE = 36;
const DAYS_TO_SHOW = 90;

export function AvailabilityCalendar({ days = [], minStayNights = 1 }: AvailabilityCalendarProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;

  const dayMap = useMemo(() => {
    const m = new Map<string, DayStatus>();
    days.forEach((d) => m.set(d.date, d));
    return m;
  }, [days]);

  const dateList = useMemo(() => {
    const start = startOfDay(new Date());
    return Array.from({ length: DAYS_TO_SHOW }, (_, i) => addDays(start, i));
  }, []);

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <Text style={styles.title}>{t("rooms.availability")}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gridWrap}>
        <View style={styles.grid}>
          {dateList.map((d) => {
            const dateStr = format(d, "yyyy-MM-dd");
            const status = dayMap.get(dateStr)?.status ?? "available";
            const isTodayDate = isToday(d);
            const bg =
              status === "booked"
                ? styles.cellBooked
                : status === "limited"
                ? styles.cellLimited
                : styles.cellAvailable;
            return (
              <View key={dateStr} style={[styles.cell, bg, isTodayDate && styles.cellToday]}>
                <Text style={styles.cellText}>{format(d, "d")}</Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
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
      </View>
      {minStayNights > 1 && (
        <Text style={styles.minStay}>
          {t("booking.min_stay")}: {minStayNights} {t("booking.nights")}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 24, paddingVertical: 24, paddingBottom: 32 },
  wrapRTL: { writingDirection: "rtl" },
  title: { fontSize: 24, fontWeight: "700", color: "#111827", marginBottom: 16 },
  gridWrap: { paddingRight: 24 },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -2 },
  cell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    margin: 2,
  },
  cellAvailable: { backgroundColor: "#dcfce7" },
  cellLimited: { backgroundColor: "#fef3c7" },
  cellBooked: { backgroundColor: "#fecaca" },
  cellToday: { borderWidth: 2, borderColor: "#1e40af" },
  cellText: { fontSize: 12, fontWeight: "600", color: "#374151" },
  legend: { flexDirection: "row", gap: 16, marginTop: 16 },
  legendRTL: { flexDirection: "row-reverse" },
  legendItem: { flexDirection: "row", alignItems: "center" },
  legendItemRTL: { flexDirection: "row-reverse" },
  legendDot: { width: 12, height: 12, borderRadius: 6, marginRight: 6 },
  legendDotAvailable: { backgroundColor: "#22c55e" },
  legendDotLimited: { backgroundColor: "#eab308" },
  legendDotBooked: { backgroundColor: "#ef4444" },
  legendText: { fontSize: 12, color: "#6b7280" },
  minStay: { fontSize: 12, color: "#6b7280", marginTop: 8 },
});
