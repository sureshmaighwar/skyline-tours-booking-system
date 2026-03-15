/**
 * Price & booking: sticky sidebar card, price 40px, dates, guests, breakdown, Book Now 56px, trust badges.
 */
import React, { useMemo } from "react";
import { View, Text, Pressable, I18nManager, StyleSheet, Platform } from "react-native";
import { addDays } from "date-fns";
import { useTranslation } from "react-i18next";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, DatePicker } from "@/components/ui";

export interface PriceBookingSectionProps {
  pricePerNight: number;
  checkIn: Date;
  checkOut: Date;
  setCheckIn: (d: Date) => void;
  setCheckOut: (d: Date) => void;
  adults: number;
  children: number;
  setAdults: (n: number) => void;
  setChildren: (n: number) => void;
  showBreakdown: boolean;
  setShowBreakdown: (v: boolean) => void;
  cleaningFee?: number;
  serviceFee?: number;
  minStayNights?: number;
  cancellationSummary?: string;
  onBookNow: () => void;
  onRequestToBook?: () => void;
  onCancellationPress?: () => void;
  isBooking?: boolean;
}

export function PriceBookingSection({
  pricePerNight,
  checkIn,
  checkOut,
  setCheckIn,
  setCheckOut,
  adults,
  children,
  setAdults,
  setChildren,
  showBreakdown,
  setShowBreakdown,
  cleaningFee = 0,
  serviceFee = 0,
  minStayNights = 1,
  cancellationSummary,
  onBookNow,
  onRequestToBook,
  onCancellationPress,
  isBooking = false,
}: PriceBookingSectionProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;

  const nights = useMemo(() => {
    const diff = Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(minStayNights, diff);
  }, [checkIn, checkOut, minStayNights]);

  const roomCharges = pricePerNight * nights;
  const cleaning = cleaningFee;
  const service = serviceFee;
  const taxes = Math.round((roomCharges + cleaning + service) * 0.1);
  const total = roomCharges + cleaning + service + taxes;

  return (
    <View style={[styles.card, isRTL && styles.cardRTL]}>
      <View style={[styles.priceRow, isRTL && styles.priceRowRTL]}>
        <Text style={styles.price}>${pricePerNight}</Text>
        <Text style={styles.perNight}>{t("rooms.per_night")}</Text>
      </View>

      <DatePicker
        label={t("booking.check_in")}
        value={checkIn}
        onChange={setCheckIn}
        minDate={new Date()}
      />
      <DatePicker
        label={t("booking.check_out")}
        value={checkOut}
        onChange={setCheckOut}
        minDate={addDays(checkIn, 1)}
      />
      {minStayNights > 1 && (
        <Text style={styles.minStay}>
          {t("booking.min_stay")}: {minStayNights} {t("booking.nights")}
        </Text>
      )}

      <Text style={styles.guestsLabel}>{t("booking.guests")}</Text>
      <View style={[styles.stepperRow, isRTL && styles.stepperRowRTL]}>
        <View style={styles.stepper}>
          <Text style={styles.stepperLabel}>{t("booking.adults")}</Text>
          <View style={[styles.stepperBtns, isRTL && styles.stepperBtnsRTL]}>
            <Pressable onPress={() => setAdults(Math.max(1, adults - 1))} style={styles.stepperBtn}>
              <Text style={styles.stepperBtnText}>−</Text>
            </Pressable>
            <Text style={styles.stepperValue}>{adults}</Text>
            <Pressable onPress={() => setAdults(Math.min(10, adults + 1))} style={styles.stepperBtn}>
              <Text style={styles.stepperBtnText}>+</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.stepper}>
          <Text style={styles.stepperLabel}>{t("booking.children")}</Text>
          <View style={[styles.stepperBtns, isRTL && styles.stepperBtnsRTL]}>
            <Pressable onPress={() => setChildren(Math.max(0, children - 1))} style={styles.stepperBtn}>
              <Text style={styles.stepperBtnText}>−</Text>
            </Pressable>
            <Text style={styles.stepperValue}>{children}</Text>
            <Pressable onPress={() => setChildren(Math.min(5, children + 1))} style={styles.stepperBtn}>
              <Text style={styles.stepperBtnText}>+</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <Pressable
        onPress={() => setShowBreakdown(!showBreakdown)}
        style={[styles.breakdownToggle, isRTL && styles.breakdownToggleRTL]}
      >
        <MaterialCommunityIcons
          name={showBreakdown ? "chevron-up" : "chevron-down"}
          size={20}
          color="#1e40af"
        />
        <Text style={styles.breakdownToggleText}>{t("booking.price_breakdown")}</Text>
      </Pressable>

      {showBreakdown && (
        <View style={styles.breakdown}>
          <View style={[styles.breakdownRow, isRTL && styles.breakdownRowRTL]}>
            <Text style={styles.breakdownLabel}>{t("booking.room_charges")}</Text>
            <Text style={styles.breakdownValue}>${roomCharges}</Text>
          </View>
          {cleaning > 0 && (
            <View style={[styles.breakdownRow, isRTL && styles.breakdownRowRTL]}>
              <Text style={styles.breakdownLabel}>{t("booking.cleaning_fee")}</Text>
              <Text style={styles.breakdownValue}>${cleaning}</Text>
            </View>
          )}
          {service > 0 && (
            <View style={[styles.breakdownRow, isRTL && styles.breakdownRowRTL]}>
              <Text style={styles.breakdownLabel}>{t("booking.service_fee")}</Text>
              <Text style={styles.breakdownValue}>${service}</Text>
            </View>
          )}
          <View style={[styles.breakdownRow, isRTL && styles.breakdownRowRTL]}>
            <Text style={styles.breakdownLabel}>{t("booking.taxes")}</Text>
            <Text style={styles.breakdownValue}>${taxes}</Text>
          </View>
          <View style={[styles.totalRow, isRTL && styles.totalRowRTL]}>
            <Text style={styles.totalLabel}>{t("booking.total")}</Text>
            <Text style={styles.totalValue}>${total}</Text>
          </View>
        </View>
      )}

      {(cancellationSummary || onCancellationPress) && (
        <Pressable onPress={onCancellationPress} style={styles.cancellationWrap}>
          <Text style={styles.cancellationLink}>{t("room_detail.cancellation_policy")}</Text>
        </Pressable>
      )}

      <View style={styles.bookBtnWrap}>
        <Button
          title={isBooking ? t("common.loading") : t("booking.book_now")}
          onPress={onBookNow}
          variant="primary"
          disabled={isBooking}
          style={styles.bookBtn}
        />
      </View>

      <View style={styles.trustBadges}>
        <View style={[styles.trustRow, isRTL && styles.trustRowRTL]}>
          <MaterialCommunityIcons name="shield-check" size={18} color="#1e40af" />
          <Text style={styles.trustText}>{t("room_detail.secure_booking")}</Text>
        </View>
        <View style={[styles.trustRow, isRTL && styles.trustRowRTL]}>
          <MaterialCommunityIcons name="tag-outline" size={18} color="#1e40af" />
          <Text style={styles.trustText}>{t("room_detail.best_price")}</Text>
        </View>
        <View style={[styles.trustRow, isRTL && styles.trustRowRTL]}>
          <MaterialCommunityIcons name="calendar-remove" size={18} color="#1e40af" />
          <Text style={styles.trustText}>{t("room_detail.free_cancellation")}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 10px 24px rgba(0,0,0,0.08)" }
      : { elevation: 6, shadowColor: "#000", shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.08, shadowRadius: 24 }),
  },
  cardRTL: { writingDirection: "rtl" },
  priceRow: { flexDirection: "row", alignItems: "baseline", marginBottom: 20 },
  priceRowRTL: { flexDirection: "row-reverse" },
  price: { fontSize: 40, fontWeight: "700", color: "#1e40af" },
  perNight: { fontSize: 14, color: "#6b7280", marginLeft: 8 },
  minStay: { fontSize: 12, color: "#6b7280", marginBottom: 12 },
  guestsLabel: { fontSize: 14, color: "#374151", marginBottom: 6 },
  stepperRow: { flexDirection: "row", gap: 16, marginBottom: 16 },
  stepperRowRTL: { flexDirection: "row-reverse" },
  stepper: { flex: 1 },
  stepperLabel: { fontSize: 12, color: "#6b7280", marginBottom: 4 },
  stepperBtns: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#d1d5db", borderRadius: 8 },
  stepperBtnsRTL: { flexDirection: "row-reverse" },
  stepperBtn: { padding: 10, minWidth: 44 },
  stepperBtnText: { fontSize: 18, fontWeight: "600", color: "#1e40af" },
  stepperValue: { flex: 1, textAlign: "center", fontSize: 16, fontWeight: "600", color: "#111827" },
  breakdownToggle: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  breakdownToggleRTL: { flexDirection: "row-reverse" },
  breakdownToggleText: { fontSize: 14, fontWeight: "600", color: "#1e40af", marginLeft: 6 },
  breakdown: { marginBottom: 16 },
  breakdownRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  breakdownRowRTL: { flexDirection: "row-reverse" },
  breakdownLabel: { fontSize: 14, color: "#6b7280" },
  breakdownValue: { fontSize: 14, fontWeight: "600", color: "#111827" },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingTop: 12, marginTop: 4, borderTopWidth: 1, borderTopColor: "#e5e7eb" },
  totalRowRTL: { flexDirection: "row-reverse" },
  totalLabel: { fontSize: 16, fontWeight: "700", color: "#111827" },
  totalValue: { fontSize: 20, fontWeight: "700", color: "#1e40af" },
  cancellationWrap: { marginBottom: 16 },
  cancellationLink: { fontSize: 14, color: "#3b82f6", fontWeight: "500" },
  bookBtnWrap: { marginBottom: 16 },
  bookBtn: { height: 56, borderRadius: 12 },
  trustBadges: { gap: 8 },
  trustRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  trustRowRTL: { flexDirection: "row-reverse" },
  trustText: { fontSize: 12, color: "#6b7280" },
});
