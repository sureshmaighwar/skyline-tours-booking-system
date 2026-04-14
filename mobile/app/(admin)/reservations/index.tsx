/**
 * Admin reservations: filters, search, export, actions (view / confirm / cancel / release hold).
 */
import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  RefreshControl,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
  Alert,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { SearchBar, Button, Input, Badge } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors } from "@/components/ui/theme";
import {
  type AdminReservation,
  getAdminReservations,
  updateAdminReservationStatus,
  releaseAdminReservationHold,
  confirmAdminReservation,
  exportAdminReservations,
  downloadAdminExport,
} from "@/services/admin.service";
import { adminStyles } from "@/styles/adminStyles";
import { formatCurrency } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errorHandler";

const STATUS_FILTERS = ["all", "confirmed", "canceled", "hold", "pending", "completed"] as const;
const SOURCE_FILTERS = ["all", "ota", "booking.com", "direct"] as const;

export default function AdminReservationsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [checkInFrom, setCheckInFrom] = useState("");
  const [checkInTo, setCheckInTo] = useState("");
  const [checkOutFrom, setCheckOutFrom] = useState("");
  const [checkOutTo, setCheckOutTo] = useState("");
  const [sourceFilter, setSourceFilter] = useState<(typeof SOURCE_FILTERS)[number]>("all");
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const listParams = {
    page,
    page_size: pageSize,
    search: search.trim() || undefined,
    ota_source: sourceFilter !== "all" ? sourceFilter : undefined,
    reservation_status: statusFilter && statusFilter !== "all" ? statusFilter : undefined,
    check_in_from: checkInFrom.trim() || undefined,
    check_in_to: checkInTo.trim() || undefined,
    check_out_from: checkOutFrom.trim() || undefined,
    check_out_to: checkOutTo.trim() || undefined,
  };

  const { data, isLoading, isRefetching, refetch, isError, error: listError } = useQuery({
    queryKey: ["admin", "reservations", listParams],
    queryFn: () => getAdminReservations(listParams),
    retry: 1,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin", "reservations"] });

  const statusMutation = useMutation({
    mutationFn: ({ id, st }: { id: string; st: "confirmed" | "cancelled" | "completed" }) =>
      updateAdminReservationStatus(id, st),
    onSuccess: invalidate,
    onError: (e) => Alert.alert(t("errors.server_error"), getErrorMessage(e)),
  });

  const releaseMutation = useMutation({
    mutationFn: (id: string) => releaseAdminReservationHold(id),
    onSuccess: invalidate,
    onError: (e) => Alert.alert(t("errors.server_error"), getErrorMessage(e)),
  });

  const confirmMutation = useMutation({
    mutationFn: (id: string) => confirmAdminReservation(id),
    onSuccess: invalidate,
    onError: (e) => Alert.alert(t("errors.server_error"), getErrorMessage(e)),
  });

  const onExport = useCallback(
    async (format: "csv" | "excel") => {
      try {
        const qp: Record<string, string> = {};
        const s = search.trim();
        if (s) qp.search = s;
        if (sourceFilter === "ota") qp.has_ota = "true";
        if (sourceFilter === "direct") qp.ota_source = "direct";
        if (sourceFilter === "booking.com") qp.ota_source = "booking.com";
        if (statusFilter && statusFilter !== "all") qp.reservation_status = statusFilter;
        if (checkInFrom.trim()) qp.check_in_from = checkInFrom.trim();
        if (checkInTo.trim()) qp.check_in_to = checkInTo.trim();
        if (checkOutFrom.trim()) qp.check_out_from = checkOutFrom.trim();
        if (checkOutTo.trim()) qp.check_out_to = checkOutTo.trim();
        const blob = await exportAdminReservations(format, qp);
        const ext = format === "excel" ? "xlsx" : "csv";
        const mime =
          format === "excel"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "text/csv";
        await downloadAdminExport(blob, `reservations_export.${ext}`, mime);
      } catch (e) {
        Alert.alert(t("errors.server_error"), getErrorMessage(e));
      }
    },
    [t, search, statusFilter, checkInFrom, checkInTo, checkOutFrom, checkOutTo]
  );

  const rows = data?.results ?? [];

  const refLabel = (r: AdminReservation) =>
    r.reservation_reference ?? r.booking_reference ?? `RES-${String(r.id).padStart(8, "0")}`;

  const openDetail = (id: number) => router.push(`/(admin)/reservations/${id}`);

  return (
    <View style={adminStyles.screen}>
      <View style={[adminStyles.filterRow, { flexDirection: rowDir, flexWrap: "wrap" }]}>
        {STATUS_FILTERS.map((s) => {
          const active = (s === "all" && !statusFilter) || statusFilter === s;
          return (
            <Pressable
              key={s}
              onPress={() => {
                setStatusFilter(s === "all" ? undefined : s);
                setPage(1);
              }}
              style={[
                adminStyles.filterChip,
                active ? adminStyles.filterChipActive : adminStyles.filterChipInactive,
              ]}
            >
              <Text
                style={[
                  adminStyles.filterChipText,
                  active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive,
                ]}
              >
                {s === "all" ? t("reservations.filter_all") : t(`reservations.status_${s}`, { defaultValue: s })}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={[adminStyles.filterRow, { flexDirection: rowDir, flexWrap: "wrap", marginTop: -6 }]}>
        {SOURCE_FILTERS.map((s) => {
          const active = sourceFilter === s;
          return (
            <Pressable
              key={s}
              onPress={() => {
                setSourceFilter(s);
                setPage(1);
              }}
              style={[
                adminStyles.filterChip,
                active ? adminStyles.filterChipActive : adminStyles.filterChipInactive,
              ]}
            >
              <Text
                style={[
                  adminStyles.filterChipText,
                  active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive,
                ]}
              >
                {s === "all"
                  ? t("common.all", { defaultValue: "All sources" })
                  : s === "ota"
                    ? t("reservations.source_all_ota")
                    : s === "booking.com"
                      ? "Booking.com"
                      : s}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={adminStyles.searchBarWrap}>
        <SearchBar
          value={search}
          onChangeText={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder={t("reservations.search_placeholder")}
        />
      </View>
      <View style={[styles.dateRow, { flexDirection: rowDir }]}>
        <View style={styles.dateField}>
          <Input
            label={t("reservations.check_in_from")}
            value={checkInFrom}
            onChangeText={(v) => {
              setCheckInFrom(v);
              setPage(1);
            }}
            placeholder={t("reservations.date_placeholder")}
            autoCapitalize="none"
          />
        </View>
        <View style={styles.dateField}>
          <Input
            label={t("reservations.check_in_to")}
            value={checkInTo}
            onChangeText={(v) => {
              setCheckInTo(v);
              setPage(1);
            }}
            placeholder={t("reservations.date_placeholder")}
            autoCapitalize="none"
          />
        </View>
        <Button
          title={t("reservations.clear_dates")}
          variant="outline"
          size="sm"
          onPress={() => {
            setCheckInFrom("");
            setCheckInTo("");
            setCheckOutFrom("");
            setCheckOutTo("");
            setPage(1);
          }}
          style={styles.clearDatesBtn}
        />
      </View>
      <View style={[styles.dateRow, { flexDirection: rowDir }]}>
        <View style={styles.dateField}>
          <Input
            label={t("reservations.check_out_from")}
            value={checkOutFrom}
            onChangeText={(v) => {
              setCheckOutFrom(v);
              setPage(1);
            }}
            placeholder={t("reservations.date_placeholder")}
            autoCapitalize="none"
          />
        </View>
        <View style={styles.dateField}>
          <Input
            label={t("reservations.check_out_to")}
            value={checkOutTo}
            onChangeText={(v) => {
              setCheckOutTo(v);
              setPage(1);
            }}
            placeholder={t("reservations.date_placeholder")}
            autoCapitalize="none"
          />
        </View>
      </View>
      <View style={[styles.exportRow, { flexDirection: rowDir }]}>
        <Button title={t("reservations.export_csv")} variant="outline" size="sm" onPress={() => onExport("csv")} />
        <Button title={t("reservations.export_excel")} variant="outline" size="sm" onPress={() => onExport("excel")} />
      </View>
      {data?.count != null && (
        <Text style={[adminStyles.statLabel, { marginBottom: 8 }]}>
          {t("admin.total_count")}: {data.count}
        </Text>
      )}
      {isError ? (
        <View style={[adminStyles.card, { marginBottom: 12, borderColor: colors.warning, borderWidth: 1 }]}>
          <Text style={adminStyles.statLabel}>{getErrorMessage(listError)}</Text>
          <Button title={t("common.retry")} variant="outline" size="sm" onPress={() => refetch()} style={{ marginTop: 8 }} />
        </View>
      ) : null}
      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <>
          <FlatList
            data={rows}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={adminStyles.scrollContent}
            refreshControl={
              <RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} colors={[colors.primary]} />
            }
            ListEmptyComponent={
              <View style={adminStyles.emptyState}>
                <Text style={adminStyles.emptyStateText}>{t("reservations.empty")}</Text>
              </View>
            }
            renderItem={({ item, index }: { item: AdminReservation; index: number }) => (
              <FadeInViewDelayed delayMs={Math.min(index * 40, 200)}>
                <View style={[adminStyles.card, { flexDirection: rowDir }]}>
                  <Pressable style={{ flex: 1 }} onPress={() => openDetail(item.id)}>
                    <View style={{ flexDirection: rowDir, alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>{refLabel(item)}</Text>
                      {item.ota_source ? (
                        <Badge variant="info" size="sm">
                          <Text style={{ fontWeight: "700" }}>
                            {item.ota_source === "booking.com" ? "Booking.com" : item.ota_source}
                            {item.ota_reservation_id ? ` · ${item.ota_reservation_id}` : ""}
                          </Text>
                        </Badge>
                      ) : (
                        <Badge variant="success" size="sm">
                          <Text style={{ fontWeight: "700" }}>{t("admin.reservation_detail.badge_direct")}</Text>
                        </Badge>
                      )}
                    </View>
                    <Text style={adminStyles.statLabel}>
                      {item.room?.room_number ?? item.room_id} · {item.check_in_date ?? item.check_in} –{" "}
                      {item.check_out_date ?? item.check_out}
                    </Text>
                    {(item.guest_first_name || item.guest_last_name || item.guest_email) ? (
                      <Text style={adminStyles.statLabel}>
                        {(item.guest_first_name || item.guest_last_name)
                          ? `${item.guest_first_name ?? ""} ${item.guest_last_name ?? ""}`.trim()
                          : item.guest_email}
                      </Text>
                    ) : null}
                    <Text style={[adminStyles.filterChipText, { color: colors.primary, marginTop: 4 }]}>
                      {formatCurrency(item.total_price ?? item.total_payment)}
                    </Text>
                    <Text style={adminStyles.statLabel}>
                      {item.reservation_status ?? item.booking_status ?? "—"} · {item.payment_status ?? "—"}
                    </Text>
                  </Pressable>
                  <View style={styles.actions}>
                    <Pressable onPress={() => openDetail(item.id)} style={styles.iconBtn}>
                      <MaterialCommunityIcons name="eye-outline" size={22} color={colors.primary} />
                    </Pressable>
                    {!item.confirmed && !item.canceled && (
                      <Pressable
                        onPress={() => confirmMutation.mutate(String(item.id))}
                        style={styles.iconBtn}
                        disabled={confirmMutation.isPending}
                      >
                        <MaterialCommunityIcons name="check-circle-outline" size={22} color={colors.success} />
                      </Pressable>
                    )}
                    {item.hold && !item.canceled && (
                      <Pressable
                        onPress={() => releaseMutation.mutate(String(item.id))}
                        style={styles.iconBtn}
                        disabled={releaseMutation.isPending}
                      >
                        <MaterialCommunityIcons name="lock-open-outline" size={22} color={colors.warning} />
                      </Pressable>
                    )}
                    {!item.canceled && (
                      <Pressable
                        onPress={() => {
                          Alert.alert(t("reservations.cancel_confirm_title"), t("reservations.cancel_confirm_body"), [
                            { text: t("common.cancel"), style: "cancel" },
                            {
                              text: t("reservations.action_cancel"),
                              style: "destructive",
                              onPress: () => statusMutation.mutate({ id: String(item.id), st: "cancelled" }),
                            },
                          ]);
                        }}
                        style={styles.iconBtn}
                      >
                        <MaterialCommunityIcons name="close-circle-outline" size={22} color={colors.error} />
                      </Pressable>
                    )}
                  </View>
                </View>
              </FadeInViewDelayed>
            )}
          />
          {data && (data.next || data.previous) && (
            <View style={[styles.paginationRow, { flexDirection: rowDir }]}>
              <Button
                title={t("common.previous")}
                variant="outline"
                size="sm"
                onPress={() => setPage((p) => Math.max(1, p - 1))}
                disabled={!data.previous}
              />
              <Text style={adminStyles.statLabel}>
                {page} / {Math.max(1, Math.ceil((data.count ?? 0) / pageSize))}
              </Text>
              <Button
                title={t("common.next")}
                variant="outline"
                size="sm"
                onPress={() => setPage((p) => p + 1)}
                disabled={!data.next}
              />
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  dateRow: { flexWrap: "wrap", alignItems: "flex-end", gap: 8, marginBottom: 12 },
  dateField: { flex: 1, minWidth: 120 },
  clearDatesBtn: { marginBottom: 4 },
  exportRow: { gap: 8, marginBottom: 8, flexWrap: "wrap" },
  actions: { alignItems: "center", justifyContent: "center", gap: 4 },
  iconBtn: { padding: 8 },
  paginationRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 12 },
});
