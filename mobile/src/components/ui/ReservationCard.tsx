/**
 * Reservation summary card: reference, room, dates, status, total, actions.
 */
import React from "react";

import { View, Text, StyleSheet, I18nManager } from "react-native";

import { format } from "date-fns";
import { useTranslation } from "react-i18next";

import type { ReservationWithRoom, Room } from "@/shared";
import { formatCurrency } from "@/utils/currency";
import {
  reservationLifecycleStatus,
  reservationPaymentUiStatus,
  reservationReferenceFromId,
} from "@/utils/reservationDisplay";

import { Badge } from "./Badge";
import { Button } from "./Button";
import { colors, spacing, typography, radius, shadows } from "./theme";

export interface ReservationCardProps {
  reservation: ReservationWithRoom;
  onView?: () => void;
  onCancel?: () => void;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
}

function getRoomDisplay(roomId: number, room: Room | undefined, roomLabel: string): string {
  if (room?.room_number) return `${roomLabel} ${room.room_number}`;
  return `${roomLabel} #${roomId}`;
}

export function ReservationCard({
  reservation,
  onView,
  onCancel,
  primaryActionLabel,
  onPrimaryAction,
}: ReservationCardProps) {
  const { t } = useTranslation();
  const roomDisplay = getRoomDisplay(reservation.room_id, reservation.room, t("ui.room"));
  const checkIn = reservation.check_in ? format(new Date(reservation.check_in), "MMM d, yyyy") : "—";
  const checkOut = reservation.check_out ? format(new Date(reservation.check_out), "MMM d, yyyy") : "—";
  const status = reservationLifecycleStatus(reservation);
  const paymentStatus = reservationPaymentUiStatus(reservation);
  const refLabel = reservationReferenceFromId(reservation.id);
  const otaLabel =
    reservation.ota_source === "booking.com"
      ? "Booking.com"
      : reservation.ota_source
        ? reservation.ota_source
        : null;

  const statusVariant =
    status === "cancelled"
      ? "error"
      : status === "completed"
        ? "success"
        : "info";

  return (
    <View style={[styles.card, shadows.md, I18nManager.isRTL && styles.cardRTL]}>
      <View style={[styles.header, I18nManager.isRTL && styles.headerRTL]}>
        <Text style={styles.ref}>#{refLabel}</Text>
        <Badge variant={statusVariant} size="sm">
          {status}
        </Badge>
      </View>
      <Text style={styles.room}>{roomDisplay}</Text>
      <View style={styles.dates}>
        <Text style={styles.dateLabel}>{t("ui.check_in")}</Text>
        <Text style={styles.dateValue}>{checkIn}</Text>
      </View>
      <View style={styles.dates}>
        <Text style={styles.dateLabel}>{t("ui.check_out")}</Text>
        <Text style={styles.dateValue}>{checkOut}</Text>
      </View>
      <View style={[styles.row, I18nManager.isRTL && styles.rowRTL]}>
        <Text style={styles.priceLabel}>{t("ui.total")}</Text>
        <Text style={styles.price}>{formatCurrency(String(reservation.total_payment))}</Text>
      </View>
      {paymentStatus !== "paid" ? (
        <Badge variant="warning" size="sm" style={styles.paymentBadge}>
          {t("ui.payment")}: {t("ui.pending")}
        </Badge>
      ) : null}
      <View style={[styles.actions, I18nManager.isRTL && styles.actionsRTL]}>
        {primaryActionLabel && onPrimaryAction ? (
          <Button
            title={primaryActionLabel}
            onPress={onPrimaryAction}
            size="sm"
            variant="primary"
          />
        ) : null}
        {onView ? (
          <Button title={t("ui.view")} onPress={onView} size="sm" variant="outline" />
        ) : null}
        {onCancel ? (
          <Button title={t("common.cancel")} onPress={onCancel} size="sm" variant="danger" />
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
  cardRTL: {
    writingDirection: "rtl",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing[2],
  },
  headerRTL: {
    flexDirection: "row-reverse",
  },
  otaBadge: {
    alignSelf: "flex-start",
    marginBottom: spacing[2],
  },
  otaRoomLabel: {
    fontSize: 12,
    color: colors.gray600,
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
  rowRTL: {
    flexDirection: "row-reverse",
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
  actionsRTL: {
    flexDirection: "row-reverse",
  },
});

export default ReservationCard;
