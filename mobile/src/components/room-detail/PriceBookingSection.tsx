/**
 * Price & booking: sticky sidebar card, price 40px, dates, guests, breakdown, Book Now 56px, trust badges.
 */
import React, { useState } from "react";

import { View, Text, Pressable, I18nManager, StyleSheet, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { addDays } from "date-fns";
import { useTranslation } from "react-i18next";

import { PriceBlock } from "@/components/guest";
import { Button, DatePicker } from "@/components/ui";
import { colors } from "@/components/ui/theme";
import { useCheckoutPricing } from "@/hooks/useCheckoutPricing";
import { formatCurrency } from "@/utils/currency";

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
  const [policyExpanded, setPolicyExpanded] = useState(false);

  const pricing = useCheckoutPricing({
    pricePerNight,
    checkIn,
    checkOut,
    cleaningFee,
    serviceFeeFlat: serviceFee,
    minStayNights,
    serviceFeeAsPercent: false,
  });
  const { nights, roomCharges, cleaning, serviceFee: service, taxes, total } = pricing;

  const onPolicyPress = () => {
    if (onCancellationPress) onCancellationPress();
    else if (cancellationSummary) setPolicyExpanded((v) => !v);
  };

  return (
    <View style={[styles.card, isRTL && styles.cardRTL]}>
      <View style={styles.cardAccent} />
      <View style={[styles.topBadgeRow, isRTL && styles.topBadgeRowRTL]}>
        <MaterialCommunityIcons name="star-four-points" size={14} color="#1e3a8a" />
        <Text style={styles.topBadgeText}>{t("booking.special_offer", { defaultValue: "Curated stay" })}</Text>
      </View>
      <View style={[styles.priceRow, isRTL && styles.priceRowRTL]}>
        <Text style={styles.price}>{formatCurrency(pricePerNight)}</Text>
        <Text style={[styles.perNight, isRTL ? { marginRight: 8 } : { marginLeft: 8 }]}>{t("rooms.per_night")}</Text>
      </View>
      <View style={[styles.metaRow, isRTL && styles.metaRowRTL]}>
        <Text style={styles.metaText}>
          {nights} {t("booking.nights")}
        </Text>
        <Text style={styles.metaDot}>•</Text>
        <Text style={styles.metaText}>
          {adults + children} {t("booking.guests")}
        </Text>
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
          color={colors.primary}
        />
        <Text style={styles.breakdownToggleText}>{t("booking.price_breakdown")}</Text>
      </Pressable>

      {showBreakdown && (
        <View style={styles.breakdown}>
          <View style={[styles.breakdownRow, isRTL && styles.breakdownRowRTL]}>
            <Text style={styles.breakdownLabel}>{t("booking.room_charges")}</Text>
            <Text style={styles.breakdownValue}>{formatCurrency(roomCharges)}</Text>
          </View>
          {cleaning > 0 && (
            <View style={[styles.breakdownRow, isRTL && styles.breakdownRowRTL]}>
              <Text style={styles.breakdownLabel}>{t("booking.cleaning_fee")}</Text>
              <Text style={styles.breakdownValue}>{formatCurrency(cleaning)}</Text>
            </View>
          )}
          {service > 0 && (
            <View style={[styles.breakdownRow, isRTL && styles.breakdownRowRTL]}>
              <Text style={styles.breakdownLabel}>{t("booking.service_fee")}</Text>
              <Text style={styles.breakdownValue}>{formatCurrency(service)}</Text>
            </View>
          )}
          <View style={[styles.breakdownRow, isRTL && styles.breakdownRowRTL]}>
            <Text style={styles.breakdownLabel}>{t("booking.taxes")}</Text>
            <Text style={styles.breakdownValue}>{formatCurrency(taxes)}</Text>
          </View>
          <View style={[styles.totalRow, isRTL && styles.totalRowRTL]}>
            <Text style={styles.totalLabel}>{t("booking.total")}</Text>
            <Text style={styles.totalValue}>{formatCurrency(total)}</Text>
          </View>
        </View>
      )}

      {(cancellationSummary || onCancellationPress) && (
        <View style={styles.cancellationBlock}>
          <Pressable onPress={onPolicyPress} style={[styles.cancellationRow, isRTL && styles.cancellationRowRTL]}>
            <MaterialCommunityIcons
              name={policyExpanded ? "chevron-up" : "chevron-down"}
              size={18}
              color="#2563eb"
            />
            <Text style={styles.cancellationLink}>{t("room_detail.cancellation_policy")}</Text>
          </Pressable>
          {policyExpanded && cancellationSummary ? (
            <Text style={[styles.cancellationBody, isRTL && styles.cardRTL]}>{cancellationSummary}</Text>
          ) : null}
        </View>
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
          <MaterialCommunityIcons name="shield-check" size={18} color={colors.primary} />
          <Text style={styles.trustText}>{t("room_detail.secure_booking")}</Text>
        </View>
        <View style={[styles.trustRow, isRTL && styles.trustRowRTL]}>
          <MaterialCommunityIcons name="tag-outline" size={18} color={colors.primary} />
          <Text style={styles.trustText}>{t("room_detail.best_price")}</Text>
        </View>
        <View style={[styles.trustRow, isRTL && styles.trustRowRTL]}>
          <MaterialCommunityIcons name="calendar-remove" size={18} color={colors.primary} />
          <Text style={styles.trustText}>{t("room_detail.free_cancellation")}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    paddingTop: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 20px 50px rgba(15,23,42,0.12)" }
      : { elevation: 8, shadowColor: "#0f172a", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.12, shadowRadius: 28 }),
  },
  cardAccent: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: "#1e3a8a",
  },
  cardRTL: { writingDirection: "rtl" },
  topBadgeRow: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#eff6ff",
    marginBottom: 12,
    gap: 6,
  },
  topBadgeRowRTL: { flexDirection: "row-reverse" },
  topBadgeText: { fontSize: 12, fontWeight: "700", color: "#1e3a8a" },
  priceRow: { flexDirection: "row", alignItems: "baseline", marginBottom: 20 },
  priceRowRTL: { flexDirection: "row-reverse" },
  price: { fontSize: 40, fontWeight: "800", color: "#0f172a", letterSpacing: -0.5 },
  perNight: { fontSize: 14, color: "#64748b", fontWeight: "600" },
  metaRow: { flexDirection: "row", alignItems: "center", marginTop: -10, marginBottom: 14 },
  metaRowRTL: { flexDirection: "row-reverse" },
  metaText: { fontSize: 12, color: "#6b7280", fontWeight: "600" },
  metaDot: { marginHorizontal: 8, color: "#9ca3af", fontSize: 12 },
  minStay: { fontSize: 12, color: "#6b7280", marginBottom: 12 },
  guestsLabel: { fontSize: 14, color: "#374151", marginBottom: 6 },
  stepperRow: { flexDirection: "row", gap: 16, marginBottom: 16 },
  stepperRowRTL: { flexDirection: "row-reverse" },
  stepper: { flex: 1 },
  stepperLabel: { fontSize: 12, color: "#6b7280", marginBottom: 4 },
  stepperBtns: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#d1d5db", borderRadius: 8 },
  stepperBtnsRTL: { flexDirection: "row-reverse" },
  stepperBtn: { padding: 10, minWidth: 44 },
  stepperBtnText: { fontSize: 18, fontWeight: "600", color: "#1e3a8a" },
  stepperValue: { flex: 1, textAlign: "center", fontSize: 16, fontWeight: "600", color: "#111827" },
  breakdownToggle: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  breakdownToggleRTL: { flexDirection: "row-reverse" },
  breakdownToggleText: { fontSize: 14, fontWeight: "600", color: "#2563eb", marginLeft: 6 },
  breakdown: { marginBottom: 16 },
  breakdownRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  breakdownRowRTL: { flexDirection: "row-reverse" },
  breakdownLabel: { fontSize: 14, color: "#6b7280" },
  breakdownValue: { fontSize: 14, fontWeight: "600", color: "#111827" },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingTop: 12, marginTop: 4, borderTopWidth: 1, borderTopColor: "#e5e7eb" },
  totalRowRTL: { flexDirection: "row-reverse" },
  totalLabel: { fontSize: 16, fontWeight: "700", color: "#111827" },
  totalValue: { fontSize: 20, fontWeight: "800", color: "#1e3a8a" },
  cancellationBlock: { marginBottom: 16 },
  cancellationRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  cancellationRowRTL: { flexDirection: "row-reverse" },
  cancellationLink: { fontSize: 14, color: "#2563eb", fontWeight: "700" },
  cancellationBody: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    color: "#475569",
  },
  bookBtnWrap: { marginBottom: 16 },
  bookBtn: { height: 56, borderRadius: 12 },
  trustBadges: { gap: 8 },
  trustRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  trustRowRTL: { flexDirection: "row-reverse" },
  trustText: { fontSize: 12, color: "#6b7280" },
});
