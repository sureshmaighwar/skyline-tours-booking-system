/**
 * Admin reservation detail: all model fields, guest info, transaction history, actions.
 */
import React from "react";
import { View, Text, ScrollView, ActivityIndicator, Alert, StyleSheet, Pressable, I18nManager } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui";
import { colors } from "@/components/ui/theme";
import {
  getAdminReservationById,
  updateAdminReservationStatus,
  releaseAdminReservationHold,
  confirmAdminReservation,
} from "@/services/admin.service";
import { transactionsService } from "@/services/transactions.service";
import { adminStyles } from "@/styles/adminStyles";
import { formatCurrency } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errorHandler";

function Field({ labelKey, value }: { labelKey: string; value: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.field}>
      <Text style={adminStyles.statLabel}>{t(labelKey)}</Text>
      <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>{value}</Text>
    </View>
  );
}

export default function AdminReservationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);

  const { data: r, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "reservation", id],
    queryFn: () => getAdminReservationById(String(id)),
    enabled: !!id,
  });

  const { data: tx = [] } = useQuery({
    queryKey: ["admin", "reservation", id, "transactions"],
    queryFn: () => transactionsService.getByReservation(Number(id)),
    enabled: !!id && !Number.isNaN(Number(id)),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["admin", "reservation", id] });
    queryClient.invalidateQueries({ queryKey: ["admin", "reservations"] });
  };

  const statusMutation = useMutation({
    mutationFn: (st: "confirmed" | "cancelled" | "completed") => updateAdminReservationStatus(String(id), st),
    onSuccess: invalidate,
    onError: (e) => Alert.alert(t("errors.server_error"), getErrorMessage(e)),
  });

  const releaseMutation = useMutation({
    mutationFn: () => releaseAdminReservationHold(String(id)),
    onSuccess: invalidate,
    onError: (e) => Alert.alert(t("errors.server_error"), getErrorMessage(e)),
  });

  const confirmMutation = useMutation({
    mutationFn: () => confirmAdminReservation(String(id)),
    onSuccess: invalidate,
    onError: (e) => Alert.alert(t("errors.server_error"), getErrorMessage(e)),
  });

  if (!id) {
    return (
      <View style={styles.centered}>
        <Text>{t("errors.not_found")}</Text>
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (error || !r) {
    return (
      <View style={styles.centered}>
        <Text style={adminStyles.statLabel}>{t("errors.not_found")}</Text>
        <Button title={t("common.back")} variant="outline" onPress={() => router.back()} style={{ marginTop: 16 }} />
      </View>
    );
  }

  const ref =
    r.reservation_reference ?? r.booking_reference ?? `RES-${String(r.id).padStart(8, "0")}`;
  const guest = r.user;

  return (
    <ScrollView style={adminStyles.screen} contentContainerStyle={[adminStyles.scrollContent, { paddingBottom: 32 }]}>
      <View style={[styles.topRow, { flexDirection: rowDir }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={colors.primary} />
        </Pressable>
        <Text style={adminStyles.sectionTitle}>{ref}</Text>
      </View>

      <View style={adminStyles.card}>
        <Text style={adminStyles.sectionTitle}>{t("reservations.section_core")}</Text>
        <Field labelKey="reservations.field_id" value={String(r.id)} />
        <Field labelKey="reservations.field_user_id" value={r.user_id != null ? String(r.user_id) : "—"} />
        <Field labelKey="reservations.field_room_id" value={String(r.room_id)} />
        <Field labelKey="reservations.field_platform_id" value={r.platform_id != null ? String(r.platform_id) : "—"} />
        <Field labelKey="reservations.field_check_in" value={String(r.check_in)} />
        <Field labelKey="reservations.field_check_out" value={String(r.check_out)} />
        <Field labelKey="reservations.field_total_payment" value={String(r.total_payment)} />
        <Field labelKey="reservations.field_actually_paid" value={String(r.actually_paid)} />
        <Field labelKey="reservations.field_confirmed" value={String(r.confirmed)} />
        <Field labelKey="reservations.field_confirmation_date" value={r.confirmation_date ?? "—"} />
        <Field labelKey="reservations.field_confirmed_by" value={r.confirmed_by ?? "—"} />
        <Field labelKey="reservations.field_canceled" value={String(r.canceled)} />
        <Field labelKey="reservations.field_cancelation_date" value={r.cancelation_date ?? "—"} />
        <Field labelKey="reservations.field_canceled_by" value={r.canceled_by ?? "—"} />
        <Field labelKey="reservations.field_cancelation_reason" value={r.cancelation_reason ?? "—"} />
        <Field labelKey="reservations.field_cancelation_policy_rate" value={String(r.cancelation_policy_rate)} />
        <Field labelKey="reservations.field_hold" value={String(r.hold)} />
        <Field labelKey="reservations.field_holding_date" value={r.holding_date ?? "—"} />
        <Field labelKey="reservations.field_held_by" value={r.held_by ?? "—"} />
        <Field labelKey="reservations.field_reservation_status" value={r.reservation_status ?? r.booking_status ?? "—"} />
        <Field labelKey="reservations.field_payment_status" value={r.payment_status ?? "—"} />
      </View>

      {r.room ? (
        <View style={[adminStyles.card, { marginTop: 16 }]}>
          <Text style={adminStyles.sectionTitle}>{t("reservations.section_room")}</Text>
          <Field labelKey="reservations.field_room_number" value={r.room.room_number ?? "—"} />
          <Field labelKey="reservations.field_room_name" value={r.room.room_name ?? "—"} />
        </View>
      ) : null}

      {guest && (
        <View style={[adminStyles.card, { marginTop: 16 }]}>
          <Text style={adminStyles.sectionTitle}>{t("reservations.section_guest")}</Text>
          <Field labelKey="auth.email" value={guest.email} />
          <Field labelKey="reservations.guest_full_name" value={`${guest.first_name ?? ""} ${guest.last_name ?? ""}`.trim() || "—"} />
          <Field labelKey="auth.phone" value={guest.phone ?? "—"} />
        </View>
      )}

      <View style={[adminStyles.card, { marginTop: 16 }]}>
        <Text style={adminStyles.sectionTitle}>{t("reservations.section_transactions")}</Text>
        {tx.length === 0 ? (
          <Text style={adminStyles.statLabel}>{t("reservations.no_transactions")}</Text>
        ) : (
          tx.map((log) => (
            <View key={log.id} style={styles.txRow}>
              <Text style={adminStyles.filterChipText}>
                #{log.id} · {log.transaction_type_name} / {log.transaction_source_name ?? "—"}
              </Text>
              <Text style={adminStyles.statLabel}>
                {formatCurrency(log.amount)} · {log.creation_date}
              </Text>
              <Text style={adminStyles.statLabel}>{log.created_by}</Text>
            </View>
          ))
        )}
      </View>

      <View style={[styles.actions, { flexDirection: rowDir }]}>
        {!r.confirmed && !r.canceled && (
          <Button
            title={t("reservations.action_confirm")}
            onPress={() => confirmMutation.mutate()}
            isLoading={confirmMutation.isPending}
          />
        )}
        {r.hold && !r.canceled && (
          <Button
            title={t("reservations.action_release_hold")}
            variant="outline"
            onPress={() => releaseMutation.mutate()}
            isLoading={releaseMutation.isPending}
          />
        )}
        {!r.canceled && (
          <Button
            title={t("reservations.action_cancel")}
            variant="danger"
            onPress={() => {
              Alert.alert(t("reservations.cancel_confirm_title"), t("reservations.cancel_confirm_body"), [
                { text: t("common.cancel"), style: "cancel" },
                {
                  text: t("reservations.action_cancel"),
                  style: "destructive",
                  onPress: () => statusMutation.mutate("cancelled"),
                },
              ]);
            }}
            isLoading={statusMutation.isPending}
          />
        )}
        <Button title={t("common.refresh")} variant="outline" onPress={() => refetch()} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  topRow: { alignItems: "center", marginBottom: 16, gap: 12 },
  backBtn: { padding: 8 },
  field: { marginBottom: 10 },
  txRow: { marginBottom: 12, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.gray200 },
  actions: { marginTop: 24, gap: 12, flexWrap: "wrap" },
});
