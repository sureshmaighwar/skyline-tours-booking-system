import React, { useState } from "react";
import { View, Text, Pressable, StyleSheet, Linking, Alert, Platform, I18nManager } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { differenceInCalendarDays, parseISO, isValid } from "date-fns";

import { Button } from "@/components/ui";
import { colors, radius, spacing, typography, shadows } from "@/components/ui/theme";
import type { AdminReservation } from "@/services/admin.service";
import { formatCurrency } from "@/utils/currency";

import { PaymentBadge, mapPaymentStatusToBadge } from "./PaymentBadge";
import { SourceBadge } from "./SourceBadge";
import { StatusBadge, mapReservationStatusToBadge } from "./StatusBadge";

export interface ReservationCardProps {
  item: AdminReservation;
  refLabel: string;
  selected: boolean;
  selectionMode: boolean;
  onToggleSelect: () => void;
  onView: () => void;
  onEdit: () => void;
  onConfirm: () => void;
  onReleaseHold: () => void;
  onCancel: () => void;
  confirmPending: boolean;
  releasePending: boolean;
  labelFor: (key: string, def: string) => string;
  /** Compact layout for multi-column grid (tablet / desktop web). */
  variant?: "default" | "grid";
}

function nightsBetween(checkIn: string, checkOut: string): number {
  try {
    const a = parseISO(checkIn.slice(0, 10));
    const b = parseISO(checkOut.slice(0, 10));
    if (!isValid(a) || !isValid(b)) return 0;
    return Math.max(0, differenceInCalendarDays(b, a));
  } catch {
    return 0;
  }
}

export function ReservationCard({
  item,
  refLabel,
  selected,
  selectionMode,
  onToggleSelect,
  onView,
  onEdit,
  onConfirm,
  onReleaseHold,
  onCancel,
  confirmPending,
  releasePending,
  labelFor,
  variant = "default",
}: ReservationCardProps) {
  const [pressed, setPressed] = useState(false);
  const grid = variant === "grid";
  const rtl = I18nManager.isRTL;
  const rowDir = rtl ? "row-reverse" : "row";

  const checkIn = item.check_in_date ?? item.check_in;
  const checkOut = item.check_out_date ?? item.check_out;
  const nights = nightsBetween(checkIn, checkOut);
  const guestName =
    `${item.guest_first_name ?? ""} ${item.guest_last_name ?? ""}`.trim() ||
    [item.user?.first_name, item.user?.last_name].filter(Boolean).join(" ") ||
    "—";
  const email = item.guest_email || item.user?.email || "";
  const phone = item.guest_phone || item.user?.phone || "";
  const roomNo = item.room?.room_number ?? String(item.room_id);
  const roomType =
    item.room && typeof item.room.room_type === "object" && item.room.room_type !== null
      ? (item.room.room_type as { type?: string; name?: string }).name ||
        (item.room.room_type as { type?: string }).type ||
        item.room.room_name
      : item.room?.room_name;
  const statusRaw = item.reservation_status ?? item.booking_status ?? "";
  const { variant: stVar, key: stKey } = mapReservationStatusToBadge(statusRaw);
  const payRaw = item.payment_status ?? "";
  const { variant: payVar, key: payKey } = mapPaymentStatusToBadge(payRaw);

  const openMore = () => {
    const buttons: { text: string; onPress?: () => void; style?: "cancel" | "destructive" }[] = [
      { text: labelFor("reservations.action_view", "View details"), onPress: onView },
      { text: labelFor("common.edit", "Edit"), onPress: onEdit },
    ];
    if (item.hold && !item.canceled) {
      buttons.push({ text: labelFor("reservations.release_hold", "Release hold"), onPress: onReleaseHold });
    }
    if (!item.confirmed && !item.canceled) {
      buttons.push({ text: labelFor("reservations.action_confirm", "Confirm"), onPress: onConfirm });
    }
    if (!item.canceled) {
      buttons.push({
        text: labelFor("reservations.action_cancel", "Cancel"),
        style: "destructive",
        onPress: onCancel,
      });
    }
    buttons.push({ text: labelFor("common.close", "Close"), style: "cancel" });
    Alert.alert(refLabel, undefined, buttons);
  };

  const body = (
    <View style={styles.cardBodyStack}>
      <View style={[styles.topRow, { flexDirection: rowDir }]}>
        {selectionMode ? (
          <Pressable onPress={onToggleSelect} style={styles.checkHit} accessibilityRole="checkbox" accessibilityState={{ checked: selected }}>
            <MaterialCommunityIcons
              name={selected ? "checkbox-marked" : "checkbox-blank-outline"}
              size={24}
              color={selected ? colors.primary : colors.gray500}
            />
          </Pressable>
        ) : null}
        <Text style={[styles.ref, grid && styles.refGrid]} numberOfLines={1}>
          {refLabel}
        </Text>
        <SourceBadge source={item.ota_source} size="sm" />
        {!selectionMode && !item.confirmed && !item.canceled ? (
          <Pressable
            onPress={onConfirm}
            disabled={confirmPending}
            style={styles.iconQuick}
            accessibilityRole="button"
            accessibilityLabel={labelFor("reservations.action_confirm", "Confirm")}
          >
            <MaterialCommunityIcons name="check-circle-outline" size={22} color={colors.success} />
          </Pressable>
        ) : null}
        {!selectionMode && item.hold && !item.canceled ? (
          <Pressable
            onPress={onReleaseHold}
            disabled={releasePending}
            style={styles.iconQuick}
            accessibilityRole="button"
            accessibilityLabel={labelFor("reservations.release_hold", "Release hold")}
          >
            <MaterialCommunityIcons name="lock-open-outline" size={22} color={colors.warning} />
          </Pressable>
        ) : null}
        <Pressable onPress={openMore} hitSlop={8} style={styles.moreBtn} accessibilityRole="button" accessibilityLabel="More">
          <MaterialCommunityIcons name="dots-vertical" size={22} color={colors.gray700} />
        </Pressable>
      </View>

      <View style={[styles.rowIcon, { flexDirection: rowDir }]}>
        <MaterialCommunityIcons name="calendar-range" size={18} color={colors.secondary} />
        <Text style={[styles.bodyText, grid && styles.bodyTextGrid]} numberOfLines={grid ? 2 : undefined}>
          {checkIn} → {checkOut}
          {nights > 0 ? (
            <Text style={styles.muted}>
              {" "}
              ({nights} {nights === 1 ? labelFor("reservations.night", "night") : labelFor("reservations.nights", "nights")})
            </Text>
          ) : null}
        </Text>
      </View>
      <View style={[styles.rowIcon, { flexDirection: rowDir }]}>
        <MaterialCommunityIcons name="door" size={18} color={colors.secondary} />
        <Text style={[styles.bodyText, grid && styles.bodyTextGrid]} numberOfLines={grid ? 2 : undefined}>
          {labelFor("reservations.room_label", "Room")} {roomNo}
          {roomType ? ` · ${roomType}` : ""}
        </Text>
      </View>

      <View style={[styles.rowIcon, { flexDirection: rowDir }]}>
        <MaterialCommunityIcons name="account" size={18} color={colors.secondary} />
        <Text style={[styles.guestName, grid && styles.guestNameGrid]} numberOfLines={1}>
          {guestName}
        </Text>
      </View>
      <View style={[styles.contactRow, { flexDirection: grid ? "column" : rowDir }, grid && styles.contactRowGrid]}>
        {email ? (
          <Pressable onPress={() => Linking.openURL(`mailto:${encodeURIComponent(email)}`)} style={grid ? { flex: 1, minWidth: 0 } : undefined}>
            <Text style={styles.link} numberOfLines={grid ? 2 : 1}>
              {email}
            </Text>
          </Pressable>
        ) : (
          <Text style={styles.muted}>—</Text>
        )}
        {email && phone && !grid ? <Text style={styles.dot}> · </Text> : null}
        {phone ? (
          <Pressable onPress={() => Linking.openURL(`tel:${phone.replace(/\s/g, "")}`)} style={grid ? styles.contactBlock : undefined}>
            <Text style={[styles.link, grid && styles.phoneInline]} numberOfLines={grid ? 2 : 1}>
              {grid ? phone.replace(/\s/g, "") : phone}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <Text style={[styles.amount, grid && styles.amountGrid]}>{formatCurrency(item.total_price ?? item.total_payment)}</Text>

      <View style={[styles.badgeRow, { flexDirection: rowDir }, grid && styles.badgeRowGrid]}>
        <PaymentBadge variant={payVar} label={payRaw || labelFor(`payment.${payKey}`, payKey)} size="sm" />
        <StatusBadge status={stVar} label={statusRaw || labelFor(`reservations.status_${stKey}`, stKey)} size="sm" />
      </View>

      <View style={[styles.actions, grid && styles.actionsGrid]}>
        <Button title={labelFor("reservations.view_details", "View")} onPress={onView} size="sm" style={grid ? { flex: 1 } : undefined} />
        {!grid ? (
          <>
            <Button title={labelFor("common.edit", "Edit")} variant="outline" onPress={onEdit} size="sm" />
            {!item.canceled ? (
              <Button title={labelFor("reservations.action_cancel", "Cancel")} variant="danger" onPress={onCancel} size="sm" />
            ) : null}
          </>
        ) : (
          <View style={[styles.actionsGridIcons, { flexDirection: rowDir }]}>
            <Pressable onPress={onEdit} style={styles.iconAct} accessibilityLabel={labelFor("common.edit", "Edit")}>
              <MaterialCommunityIcons name="pencil-outline" size={20} color={colors.primary} />
            </Pressable>
            {!item.canceled ? (
              <Pressable onPress={onCancel} style={styles.iconAct} accessibilityLabel={labelFor("reservations.action_cancel", "Cancel")}>
                <MaterialCommunityIcons name="close-circle-outline" size={20} color={colors.error} />
              </Pressable>
            ) : null}
          </View>
        )}
      </View>
    </View>
  );

  return (
    <Pressable
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={({ pressed: layoutPressed }) => [
        styles.card,
        grid && styles.cardGrid,
        (pressed || layoutPressed) && styles.cardHover,
        selected && styles.cardSelected,
      ]}
    >
      {grid ? <View style={styles.cardInnerGrid}>{body}</View> : body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cardBodyStack: {
    width: "100%",
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing[4],
    marginBottom: spacing[3],
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  cardGrid: {
    padding: spacing[3],
    marginBottom: 0,
    flex: 1,
    minHeight: 0,
    alignSelf: "stretch",
  },
  cardInnerGrid: {
    flex: 1,
    justifyContent: "space-between",
    minHeight: 200,
  },
  cardHover: {
    borderColor: colors.secondaryLight,
    ...shadows.md,
    transform: [{ translateY: -2 }],
  },
  cardSelected: {
    borderColor: colors.primary,
    backgroundColor: "#eff6ff",
  },
  topRow: { alignItems: "center", marginBottom: spacing[2], gap: spacing[2] },
  checkHit: { padding: spacing[1] },
  ref: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    fontSize: 15,
    fontWeight: "700",
    color: colors.gray900,
    flex: 1,
    minWidth: 0,
  },
  refGrid: { fontSize: 13 },
  moreBtn: { padding: spacing[1] },
  iconQuick: { padding: spacing[1] },
  rowIcon: { alignItems: "center", gap: spacing[2], marginBottom: spacing[1] },
  bodyText: { ...typography.sm, color: colors.gray800, flex: 1 },
  bodyTextGrid: { ...typography.sm, color: colors.gray800, flex: 1, lineHeight: 18 },
  muted: { color: colors.gray500, fontWeight: "400" },
  guestName: { ...typography.base, fontWeight: "600", color: colors.gray900, flex: 1 },
  guestNameGrid: { ...typography.sm, fontWeight: "700" },
  contactRow: { flexWrap: "wrap", alignItems: "center", marginBottom: spacing[2], gap: 4 },
  contactRowGrid: { marginBottom: spacing[2], gap: spacing[1], alignItems: "stretch" },
  contactBlock: { alignSelf: "stretch" },
  phoneInline: { ...typography.xs },
  link: { ...typography.sm, color: colors.primary, fontWeight: "600", textDecorationLine: "underline" },
  dot: { color: colors.gray500 },
  amount: {
    ...typography.xl,
    fontWeight: "800",
    color: colors.primary,
    marginBottom: spacing[2],
  },
  amountGrid: { ...typography.lg, marginBottom: spacing[1] },
  badgeRow: { flexWrap: "wrap", gap: spacing[2], marginBottom: spacing[3] },
  badgeRowGrid: { marginBottom: spacing[2] },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] },
  actionsGrid: { alignItems: "center", gap: spacing[2], marginTop: "auto" },
  actionsGridIcons: { gap: spacing[1], alignItems: "center" },
  iconAct: { padding: spacing[2], borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
});
