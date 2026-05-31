import React from "react";

import { View, Text, Image, StyleSheet, I18nManager } from "react-native";

import { GuestSurface } from "@/components/guest";
import { colors, radius, typography } from "@/components/ui/theme";
import type { RoomDetail } from "@/services/rooms.service";
import { formatCurrency } from "@/utils/currency";
import { getPublicRoomTitle, getPublicRoomTypeLabel } from "@/utils/roomDisplay";

export interface CheckoutOrderSummaryProps {
  room?: RoomDetail;
  roomImage?: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  roomCharges: number;
  taxes: number;
  serviceFee: number;
  discountAmount: number;
  total: number;
  sticky?: boolean;
}

function Row({
  label,
  value,
  bold,
  accent,
  total: isTotal,
  isRTL,
}: {
  label: string;
  value: string;
  bold?: boolean;
  accent?: boolean;
  total?: boolean;
  isRTL: boolean;
}) {
  return (
    <View style={[styles.row, isRTL && styles.rowRTL]}>
      <Text style={[styles.rowLabel, bold && styles.rowBold, isTotal && styles.rowTotalLabel]}>{label}</Text>
      <Text style={[styles.rowValue, bold && styles.rowBold, accent && styles.rowAccent, isTotal && styles.rowTotalValue]}>
        {value}
      </Text>
    </View>
  );
}

export function CheckoutOrderSummary({
  room,
  roomImage,
  checkIn,
  checkOut,
  nights,
  adults,
  children,
  roomCharges,
  taxes,
  serviceFee,
  discountAmount,
  total,
  sticky,
}: CheckoutOrderSummaryProps) {
  const isRTL = I18nManager.isRTL;

  return (
    <GuestSurface style={[styles.card, sticky && styles.sticky]} padding={5}>
      {room ? (
        <View style={[styles.hero, isRTL && styles.heroRTL]}>
          {roomImage ? (
            <Image source={{ uri: roomImage }} style={styles.heroImg} resizeMode="cover" />
          ) : null}
          <View style={styles.heroText}>
            <Text style={styles.heroTitle} numberOfLines={2}>
              {getPublicRoomTitle(room)}
            </Text>
            <Text style={styles.heroMeta}>{getPublicRoomTypeLabel(room)}</Text>
            <Text style={styles.heroMeta}>
              {checkIn} → {checkOut}
            </Text>
          </View>
        </View>
      ) : null}
      <Row label="Nights" value={String(nights)} isRTL={isRTL} />
      <Row label="Guests" value={`${adults} · ${children}`} isRTL={isRTL} />
      <View style={styles.divider} />
      <Row label="Subtotal" value={formatCurrency(roomCharges)} bold isRTL={isRTL} />
      <Row label="Taxes" value={formatCurrency(taxes)} isRTL={isRTL} />
      <Row label="Service fee" value={formatCurrency(serviceFee)} isRTL={isRTL} />
      {discountAmount > 0 ? (
        <Row label="Discount" value={`− ${formatCurrency(discountAmount)}`} accent isRTL={isRTL} />
      ) : null}
      <View style={styles.divider} />
      <Row label="Total" value={formatCurrency(total)} total isRTL={isRTL} />
    </GuestSurface>
  );
}

const styles = StyleSheet.create({
  card: { width: "100%" },
  sticky: {
    position: "sticky" as object,
    top: 16,
  },
  hero: { flexDirection: "row", gap: 12, marginBottom: 16 },
  heroRTL: { flexDirection: "row-reverse" },
  heroImg: { width: 88, height: 72, borderRadius: radius.lg },
  heroText: { flex: 1, minWidth: 0 },
  heroTitle: { ...typography.base, fontWeight: "800", color: colors.gray900, marginBottom: 4 },
  heroMeta: { ...typography.sm, color: colors.gray600 },
  row: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  rowRTL: { flexDirection: "row-reverse" },
  rowLabel: { ...typography.sm, color: colors.gray600 },
  rowValue: { ...typography.sm, fontWeight: "600", color: colors.gray900 },
  rowBold: { fontWeight: "700" },
  rowAccent: { color: colors.success },
  rowTotalLabel: { fontSize: 16, fontWeight: "800", color: colors.gray900 },
  rowTotalValue: { fontSize: 20, fontWeight: "800", color: colors.primary },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 12 },
});
