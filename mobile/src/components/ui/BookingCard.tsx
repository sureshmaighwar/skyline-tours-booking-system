/**
 * BookingCard: reference, room info, dates, status badge, total price, action buttons.
 */
import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { format } from "date-fns";
import { colors, spacing, typography, radius, shadows } from "./theme";
import { Badge } from "./Badge";
import { Button } from "./Button";
import type { Booking, Room } from "@shared/types";

export interface BookingCardProps {
  booking: Booking;
  onView?: () => void;
  onCancel?: () => void;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
}

function getRoomDisplay(room: number | Room): string {
  if (typeof room === "object" && room?.room_number) return `Room ${room.room_number}`;
  return `Room #${room}`;
}

export function BookingCard({
  booking,
  onView,
  onCancel,
  primaryActionLabel,
  onPrimaryAction,
}: BookingCardProps) {
  const roomDisplay = getRoomDisplay(booking.room);
  const checkIn = booking.check_in_date ? format(new Date(booking.check_in_date), "MMM d, yyyy") : "—";
  const checkOut = booking.check_out_date ? format(new Date(booking.check_out_date), "MMM d, yyyy") : "—";
  const status = booking.booking_status ?? "confirmed";
  const paymentStatus = booking.payment_status ?? "pending";

  const statusVariant =
    status.toLowerCase() === "cancelled"
      ? "error"
      : status.toLowerCase() === "completed"
      ? "success"
      : "info";

  return (
    <View style={[styles.card, shadows.md]}>
      <View style={styles.header}>
        <Text style={styles.ref}>#{booking.booking_reference}</Text>
        <Badge variant={statusVariant} size="sm">
          {status}
        </Badge>
      </View>
      <Text style={styles.room}>{roomDisplay}</Text>
      <View style={styles.dates}>
        <Text style={styles.dateLabel}>Check-in</Text>
        <Text style={styles.dateValue}>{checkIn}</Text>
      </View>
      <View style={styles.dates}>
        <Text style={styles.dateLabel}>Check-out</Text>
        <Text style={styles.dateValue}>{checkOut}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.priceLabel}>Total</Text>
        <Text style={styles.price}>${booking.total_price}</Text>
      </View>
      {paymentStatus !== "paid" ? (
        <Badge variant="warning" size="sm" style={styles.paymentBadge}>
          Payment: {paymentStatus}
        </Badge>
      ) : null}
      <View style={styles.actions}>
        {primaryActionLabel && onPrimaryAction ? (
          <Button
            title={primaryActionLabel}
            onPress={onPrimaryAction}
            size="sm"
            variant="primary"
          />
        ) : null}
        {onView ? (
          <Button title="View" onPress={onView} size="sm" variant="outline" />
        ) : null}
        {onCancel ? (
          <Button title="Cancel" onPress={onCancel} size="sm" variant="danger" />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing[4],
    marginBottom: spacing[4],
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing[2],
  },
  ref: {
    ...typography.sm,
    fontWeight: "600",
    color: colors.gray700,
  },
  room: {
    ...typography.lg,
    fontWeight: "600",
    color: colors.gray900,
    marginBottom: spacing[3],
  },
  dates: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: spacing[1],
  },
  dateLabel: {
    ...typography.sm,
    color: colors.gray600,
  },
  dateValue: {
    ...typography.sm,
    fontWeight: "500",
    color: colors.gray900,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing[3],
    paddingTop: spacing[3],
    borderTopWidth: 1,
    borderTopColor: colors.gray200,
  },
  priceLabel: {
    ...typography.sm,
    color: colors.gray600,
  },
  price: {
    ...typography.lg,
    fontWeight: "700",
    color: colors.primary,
  },
  paymentBadge: {
    marginTop: spacing[2],
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
    marginTop: spacing[4],
  },
});

export default BookingCard;
