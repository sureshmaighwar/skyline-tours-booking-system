/**
 * Reservation summary card: reference, room, dates, status, total, actions.
 */
import React, { useMemo } from "react";

import { View, Text, StyleSheet, I18nManager, Platform } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { format } from "date-fns";
import { useTranslation } from "react-i18next";

import type { ReservationWithRoom, Room } from "@/shared";
import { formatCurrency } from "@/utils/currency";
import {
  getPublicRoomTitle,
  getPublicRoomTypeLabel,
} from "@/utils/roomDisplay";
import {
  reservationLifecycleStatus,
  reservationPaymentUiStatus,
  reservationReferenceFromId,
  type ReservationLifecycleStatus,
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

function getRoomDisplay(roomId: number | undefined, room: Room | undefined): string {
  if (room) {
    const title = getPublicRoomTitle(room);
    const type = getPublicRoomTypeLabel(room);
    if (type && type.toLowerCase() !== title.toLowerCase()) {
      return `${title} · ${type}`;
    }
    return title;
  }
  const id = roomId ?? room?.id;
  return id != null ? `#${id}` : "—";
}

function lifecycleStatusLabel(t: (k: string) => string, s: ReservationLifecycleStatus): string {
  const keys: Record<ReservationLifecycleStatus, string> = {
    cancelled: "bookings.cancelled",
    completed: "bookings.completed",
    confirmed: "bookings.status_confirmed",
    pending: "bookings.status_pending",
  };
  return t(keys[s]);
}

export function ReservationCard({
  reservation,
  onView,
  onCancel,
  primaryActionLabel,
  onPrimaryAction,
}: ReservationCardProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const roomId =
    reservation.room_id ??
    (typeof reservation.room === "number" ? reservation.room : (reservation.room as Room | undefined)?.id);
  const roomObj = typeof reservation.room === "object" && reservation.room !== null ? reservation.room : undefined;
  const roomDisplay = getRoomDisplay(roomId, roomObj);
  const checkIn = reservation.check_in ? format(new Date(reservation.check_in), "MMM d, yyyy") : "—";
  const checkOut = reservation.check_out ? format(new Date(reservation.check_out), "MMM d, yyyy") : "—";
  const status = reservationLifecycleStatus(reservation);
  const paymentStatus = reservationPaymentUiStatus(reservation);
  const refLabel = reservationReferenceFromId(reservation.id);

  const statusBadgeVariant =
    status === "cancelled" ? "error" : status === "completed" ? "success" : "info";

  const statusText = useMemo(() => lifecycleStatusLabel(t, status), [t, status]);

  const accentColor =
    status === "cancelled"
      ? colors.error
      : status === "completed"
        ? colors.success
        : status === "confirmed"
          ? colors.primary
          : colors.warning;

  return (
    <View style={[styles.outer, shadows.lg, isRTL && styles.cardRTL]}>
      <View style={[styles.accent, { backgroundColor: accentColor }]} />
      <View style={styles.cardInner}>
        <View style={[styles.header, isRTL && styles.headerRTL]}>
          <View style={styles.refRow}>
            <MaterialCommunityIcons name="identifier" size={16} color={colors.gray500} />
            <Text style={styles.ref}>#{refLabel}</Text>
          </View>
          <Badge variant={statusBadgeVariant} size="sm">
            {statusText}
          </Badge>
        </View>

        <View style={[styles.roomRow, isRTL && styles.rowReverse]}>
          <View style={styles.roomIconWrap}>
            <MaterialCommunityIcons name="door" size={22} color={colors.primary} />
          </View>
          <Text style={styles.room} numberOfLines={2}>
            {roomDisplay}
          </Text>
        </View>

        <View style={styles.datesBlock}>
          <View style={[styles.dateChip, isRTL && styles.dateChipRtl]}>
            <MaterialCommunityIcons name="login-variant" size={18} color={colors.primary} />
            <View style={styles.dateChipText}>
              <Text style={styles.dateLabel}>{t("ui.check_in")}</Text>
              <Text style={styles.dateValue}>{checkIn}</Text>
            </View>
          </View>
          <View style={[styles.dateChip, isRTL && styles.dateChipRtl]}>
            <MaterialCommunityIcons name="logout-variant" size={18} color={colors.primary} />
            <View style={styles.dateChipText}>
              <Text style={styles.dateLabel}>{t("ui.check_out")}</Text>
              <Text style={styles.dateValue}>{checkOut}</Text>
            </View>
          </View>
        </View>

        <View style={[styles.totalStrip, isRTL && styles.totalStripRtl]}>
          <Text style={styles.totalStripLabel}>{t("ui.total")}</Text>
          <Text style={styles.price}>{formatCurrency(String(reservation.total_payment))}</Text>
        </View>

        {paymentStatus !== "paid" ? (
          <View style={[styles.payRow, isRTL && styles.rowReverse]}>
            <MaterialCommunityIcons name="credit-card-clock-outline" size={18} color={colors.warning} />
            <Text style={styles.payText}>
              {t("ui.payment")}: {t("ui.pending")}
            </Text>
          </View>
        ) : (
          <View style={[styles.payRow, styles.payRowOk, isRTL && styles.rowReverse]}>
            <MaterialCommunityIcons name="check-decagram" size={18} color={colors.success} />
            <Text style={styles.payTextOk}>{t("ui.paid")}</Text>
          </View>
        )}

        <View style={[styles.actions, isRTL && styles.actionsRTL]}>
          {primaryActionLabel && onPrimaryAction ? (
            <View style={styles.actionGrow}>
              <Button title={primaryActionLabel} onPress={onPrimaryAction} size="sm" variant="primary" style={styles.btnFill} />
            </View>
          ) : null}
          {onView ? (
            <View style={styles.actionGrow}>
              <Button title={t("ui.view")} onPress={onView} size="sm" variant="outline" style={styles.btnFill} />
            </View>
          ) : null}
          {onCancel ? (
            <View style={styles.actionGrow}>
              <Button title={t("common.cancel")} onPress={onCancel} size="sm" variant="danger" style={styles.btnFill} />
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    ...(Platform.OS === "web" ? ({ boxShadow: "0 8px 28px rgba(30, 58, 138, 0.08)" } as object) : {}),
  },
  accent: {
    width: 5,
    alignSelf: "stretch",
    minHeight: 120,
  },
  cardInner: {
    flex: 1,
    padding: spacing[4],
  },
  cardRTL: {
    writingDirection: "rtl",
    flexDirection: "row-reverse",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing[3],
    gap: 8,
  },
  headerRTL: {
    flexDirection: "row-reverse",
  },
  refRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  ref: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.gray600,
    letterSpacing: 0.3,
  },
  roomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: spacing[4],
  },
  rowReverse: {
    flexDirection: "row-reverse",
  },
  roomIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primaryLight + "22",
    alignItems: "center",
    justifyContent: "center",
  },
  room: {
    ...typography.xl,
    fontWeight: "800",
    color: colors.gray900,
    flex: 1,
  },
  datesBlock: {
    gap: spacing[2],
    marginBottom: spacing[3],
  },
  dateChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.gray50,
    borderRadius: radius.lg,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dateChipRtl: {
    flexDirection: "row-reverse",
  },
  dateChipText: {
    flex: 1,
  },
  dateLabel: {
    ...typography.xs,
    fontWeight: "700",
    color: colors.gray500,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  dateValue: {
    ...typography.base,
    fontWeight: "700",
    color: colors.gray900,
  },
  totalStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[3],
    borderRadius: radius.lg,
    backgroundColor: colors.primaryLight + "12",
    borderWidth: 1,
    borderColor: colors.primary + "22",
    marginBottom: spacing[2],
  },
  totalStripRtl: {
    flexDirection: "row-reverse",
  },
  totalStripLabel: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.gray700,
  },
  price: {
    ...typography.lg,
    fontWeight: "800",
    color: colors.primaryDark,
  },
  payRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: colors.warning + "18",
    marginBottom: spacing[3],
  },
  payRowOk: {
    backgroundColor: colors.success + "18",
  },
  payText: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.warning,
  },
  payTextOk: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.success,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
    marginTop: spacing[1],
  },
  actionsRTL: {
    flexDirection: "row-reverse",
  },
  actionGrow: {
    flex: 1,
    minWidth: 100,
  },
  btnFill: {
    width: "100%",
    alignSelf: "stretch",
  },
});

export default ReservationCard;
