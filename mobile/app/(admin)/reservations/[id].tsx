/**
 * Admin reservation detail — card layout, OTA / Booking.com emphasis, collapsible technical fields.
 */
import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  Alert,
  StyleSheet,
  Pressable,
  I18nManager,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button, Badge } from "@/components/ui";
import { colors, spacing, radius, typography } from "@/components/ui/theme";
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
import { openExternalUrl } from "@/utils/openExternalUrl";

const REFETCH_MS = 30_000;

function useLocale(): string {
  const { i18n } = useTranslation();
  const lang = (i18n.language || "en").split("-")[0];
  if (lang === "ar") return "ar";
  if (lang === "ur") return "ur";
  return "en";
}

function formatStayDate(iso: string, locale: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleDateString(locale, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  } catch {
    return d.toDateString();
  }
}

function nightCount(checkIn: string, checkOut: string): number {
  const a = new Date(`${checkIn}T12:00:00`).getTime();
  const b = new Date(`${checkOut}T12:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return 0;
  return Math.round((b - a) / (86400 * 1000));
}

function SectionCard({
  icon,
  title,
  children,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  children: React.ReactNode;
}) {
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  return (
    <View style={styles.sectionCard}>
      <View style={[styles.sectionHead, { flexDirection: rowDir }]}>
        <MaterialCommunityIcons name={icon} size={22} color={colors.primary} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function InfoRow({
  label,
  value,
  multiline,
}: {
  label: string;
  value: string;
  multiline?: boolean;
}) {
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  return (
    <View style={[styles.infoRow, { flexDirection: rowDir }]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, multiline && styles.infoValueMulti]} selectable={multiline}>
        {value}
      </Text>
    </View>
  );
}

export default function AdminReservationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const locale = useLocale();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  const [technicalOpen, setTechnicalOpen] = useState(false);

  const { data: r, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ["admin", "reservation", id],
    queryFn: () => getAdminReservationById(String(id)),
    enabled: !!id,
    refetchInterval: REFETCH_MS,
    refetchIntervalInBackground: false,
  });

  const { data: tx = [] } = useQuery({
    queryKey: ["admin", "reservation", id, "transactions"],
    queryFn: () => transactionsService.getByReservation(Number(id)),
    enabled: !!id && !Number.isNaN(Number(id)),
    refetchInterval: REFETCH_MS,
    refetchIntervalInBackground: false,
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

  const otaDisplay = useMemo(() => {
    if (!r?.ota_source) return null;
    return r.ota_source === "booking.com" ? "Booking.com" : r.ota_source;
  }, [r?.ota_source]);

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
        <MaterialCommunityIcons name="alert-circle-outline" size={48} color={colors.error} />
        <Text style={styles.errorTitle}>{t("admin.reservation_detail.error_load")}</Text>
        <Button title={t("common.retry")} variant="outline" onPress={() => refetch()} style={{ marginTop: 16 }} />
        <Button title={t("common.back")} variant="outline" onPress={() => router.back()} style={{ marginTop: 8 }} />
      </View>
    );
  }

  const ref = r.reservation_reference ?? r.booking_reference ?? `RES-${String(r.id).padStart(8, "0")}`;
  const guest = r.user;
  const statusRaw = (r.reservation_status ?? r.booking_status ?? "pending").toLowerCase();
  const payRaw = (r.payment_status ?? "pending").toLowerCase();

  const statusVariant: "success" | "error" | "info" =
    statusRaw === "cancelled" || statusRaw === "canceled" ? "error" : statusRaw === "confirmed" ? "success" : "info";
  const payVariant: "success" | "warning" | "info" =
    payRaw === "paid" ? "success" : payRaw === "refunded" ? "warning" : "info";

  const checkIn = r.check_in_date ?? r.check_in;
  const checkOut = r.check_out_date ?? r.check_out;
  const nights = nightCount(String(checkIn), String(checkOut));
  const total = formatCurrency(r.total_price ?? r.total_payment);

  const guestName =
    guest && `${guest.first_name ?? ""} ${guest.last_name ?? ""}`.trim()
      ? `${guest.first_name ?? ""} ${guest.last_name ?? ""}`.trim()
      : `${r.guest_first_name ?? ""} ${r.guest_last_name ?? ""}`.trim() || "—";
  const guestEmail = guest?.email || r.guest_email || "—";
  const guestPhone = guest?.phone || r.guest_phone || "—";

  const openOtaExtranet = async () => {
    const result = await openExternalUrl(r.ota_extranet_url);
    if (!result.ok) {
      Alert.alert(
        t("common.error"),
        result.reason === "empty" ? t("ota.no_extranet_url") : t("ota.cannot_open_link")
      );
    }
  };

  const isBooking = r.ota_source === "booking.com";

  return (
    <ScrollView
      style={adminStyles.screen}
      contentContainerStyle={[adminStyles.scrollContent, { paddingBottom: spacing[10] }]}
    >
      <View style={[styles.topRow, { flexDirection: rowDir }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityRole="button">
          <MaterialCommunityIcons name="arrow-left" size={24} color={colors.primary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.pageTitle}>{t("admin.reservation_detail.title")}</Text>
          <Text style={styles.pageRef}>{ref}</Text>
        </View>
        <Pressable
          onPress={() => refetch()}
          style={[styles.iconPill, isRefetching && { opacity: 0.6 }]}
          accessibilityRole="button"
        >
          <MaterialCommunityIcons name="refresh" size={22} color={colors.primary} />
        </Pressable>
      </View>

      {/* Hero */}
      <View style={[styles.hero, isBooking && styles.heroBooking]}>
        <View style={[styles.heroTop, { flexDirection: rowDir }]}>
          <View style={{ flex: 1 }}>
            {otaDisplay ? (
              <View style={[styles.heroOtaRow, { flexDirection: rowDir }]}>
                <MaterialCommunityIcons
                  name={isBooking ? "book-open-variant" : "earth"}
                  size={26}
                  color={isBooking ? "#fff" : colors.primary}
                />
                <Text style={[styles.heroOtaTitle, isBooking && styles.heroOtaTitleOnDark]}>{otaDisplay}</Text>
              </View>
            ) : (
              <Text style={styles.heroDirect}>{t("admin.reservation_detail.direct_booking")}</Text>
            )}
            {r.ota_reservation_id ? (
              <Text style={[styles.heroOtaSub, isBooking && styles.heroOtaSubOnDark]}>
                {t("ota.external_id")}: {r.ota_reservation_id}
              </Text>
            ) : null}
          </View>
          <View style={styles.badgeCol}>
            <Badge variant={statusVariant} size="sm">
              <Text style={{ fontWeight: "700" }}>
                {t(`reservations.status_${statusRaw}`, { defaultValue: statusRaw })}
              </Text>
            </Badge>
            <Badge variant={payVariant} size="sm">
              <Text style={{ fontWeight: "700" }}>
                {t(`payment.status_${payRaw}`, { defaultValue: payRaw })}
              </Text>
            </Badge>
          </View>
        </View>

        <View style={[styles.heroStats, isWide && styles.heroStatsWide]}>
          <View style={styles.statBox}>
            <MaterialCommunityIcons name="cash" size={20} color={isBooking ? "#bfdbfe" : colors.primary} />
            <Text style={[styles.statLab, isBooking && styles.statLabOnDark]}>{t("booking.total")}</Text>
            <Text style={[styles.statVal, isBooking && styles.statValOnDark]}>{total}</Text>
          </View>
          <View style={styles.statBox}>
            <MaterialCommunityIcons name="moon-waning-crescent" size={20} color={isBooking ? "#bfdbfe" : colors.primary} />
            <Text style={[styles.statLab, isBooking && styles.statLabOnDark]}>{t("admin.reservation_detail.nights")}</Text>
            <Text style={[styles.statVal, isBooking && styles.statValOnDark]}>{nights}</Text>
          </View>
          <View style={styles.statBox}>
            <MaterialCommunityIcons name="credit-card-outline" size={20} color={isBooking ? "#bfdbfe" : colors.primary} />
            <Text style={[styles.statLab, isBooking && styles.statLabOnDark]}>{t("reservations.field_payment_status")}</Text>
            <Text style={[styles.statVal, styles.statValSm, isBooking && styles.statValOnDark]}>
              {t(`payment.status_${payRaw}`, { defaultValue: payRaw })}
            </Text>
          </View>
          {isBooking && (r.ota_adults || r.ota_children) ? (
            <View style={styles.statBox}>
              <MaterialCommunityIcons name="account-group-outline" size={20} color="#bfdbfe" />
              <Text style={[styles.statLab, styles.statLabOnDark]}>{t("ota.occupancy")}</Text>
              <Text style={[styles.statVal, styles.statValSm, styles.statValOnDark]} numberOfLines={2}>
                {[r.ota_adults ? `${t("booking.adults")} ${r.ota_adults}` : "", r.ota_children ? `${t("booking.children")} ${r.ota_children}` : ""]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Stay */}
      <SectionCard icon="calendar-range" title={t("admin.reservation_detail.stay_overview")}>
        <InfoRow label={t("reservations.field_check_in")} value={formatStayDate(String(checkIn), locale)} />
        <InfoRow label={t("reservations.field_check_out")} value={formatStayDate(String(checkOut), locale)} />
        <InfoRow
          label={t("admin.reservation_detail.length_of_stay")}
          value={t("admin.reservation_detail.nights_count", { count: nights })}
        />
      </SectionCard>

      {/* Room */}
      {r.room ? (
        <SectionCard icon="door" title={t("reservations.section_room")}>
          <InfoRow label={t("reservations.field_room_number")} value={r.room.room_number ?? "—"} />
          <InfoRow label={t("reservations.field_room_name")} value={r.room.room_name ?? "—"} />
        </SectionCard>
      ) : (
        <SectionCard icon="door" title={t("reservations.section_room")}>
          <InfoRow label={t("reservations.field_room_id")} value={String(r.room_id)} />
        </SectionCard>
      )}

      {/* OTA */}
      {otaDisplay ? (
        <SectionCard icon="web" title={t("ota.section_title")}>
          <InfoRow label={t("ota.source")} value={otaDisplay} />
          <InfoRow label={t("ota.external_id")} value={r.ota_reservation_id ?? "—"} />
          {r.ota_booking_number_meta &&
          r.ota_booking_number_meta !== (r.ota_reservation_id ?? "") ? (
            <InfoRow label={t("ota.booking_number")} value={r.ota_booking_number_meta} />
          ) : null}
          <InfoRow label={t("ota.property_name")} value={r.ota_property_name ?? "—"} multiline />
          <InfoRow label={t("ota.room_on_platform")} value={r.ota_room_label ?? "—"} multiline />
          {r.ota_meal_plan ? <InfoRow label={t("ota.meal_plan")} value={r.ota_meal_plan} multiline /> : null}
          {r.ota_total_price_formatted ? (
            <InfoRow label={t("ota.total_on_platform")} value={r.ota_total_price_formatted} />
          ) : null}
          {r.ota_price_currency ? <InfoRow label={t("ota.currency_code")} value={r.ota_price_currency} /> : null}
          {r.ota_commission_formatted ? (
            <InfoRow label={t("ota.commission")} value={r.ota_commission_formatted} />
          ) : null}
          {r.ota_book_date ? <InfoRow label={t("ota.book_date")} value={r.ota_book_date} /> : null}
          {r.ota_length_of_stay ? (
            <InfoRow label={t("ota.stay_length_platform")} value={r.ota_length_of_stay} />
          ) : null}
          {r.ota_guest_country ? <InfoRow label={t("ota.guest_country")} value={r.ota_guest_country} /> : null}
          {r.ota_adults || r.ota_children ? (
            <InfoRow
              label={t("ota.occupancy")}
              value={
                [
                  r.ota_adults ? `${t("ota.adults")}: ${r.ota_adults}` : "",
                  r.ota_children ? `${t("ota.children")}: ${r.ota_children}` : "",
                ]
                  .filter(Boolean)
                  .join(" · ") || "—"
              }
            />
          ) : null}
          {r.ota_synced_at ? (
            <InfoRow label={t("ota.synced_at")} value={r.ota_synced_at} multiline />
          ) : null}
          {Array.isArray(r.ota_charges) && r.ota_charges.length > 0 ? (
            <View style={{ marginTop: spacing[2] }}>
              <Text style={styles.chargesTitle}>{t("ota.charges_title")}</Text>
              {r.ota_charges.map((ch, idx) => (
                <Text key={idx} style={styles.chargeLine} selectable>
                  {(ch.name || "—") +
                    (ch.amount_flat != null
                      ? ` · ${ch.amount_flat}${ch.currency ? ` ${ch.currency}` : ""}`
                      : "") +
                    (ch.excluded ? ` (${t("ota.charge_excluded")})` : "")}
                </Text>
              ))}
            </View>
          ) : null}
          {r.ota_extranet_url ? (
            <Button
              title={t("ota.open_extranet")}
              variant="outline"
              onPress={openOtaExtranet}
              style={{ marginTop: spacing[3] }}
            />
          ) : null}
        </SectionCard>
      ) : null}

      {/* Guest */}
      <SectionCard icon="account-heart-outline" title={t("reservations.section_guest")}>
        <InfoRow label={t("reservations.guest_full_name")} value={guestName} />
        <InfoRow label={t("auth.email")} value={guestEmail} multiline />
        <InfoRow label={t("auth.phone")} value={guestPhone} />
        {r.guest_id_number ? (
          <InfoRow label={t("admin.reservation_detail.guest_id_doc")} value={r.guest_id_number} />
        ) : null}
      </SectionCard>

      {/* Financial */}
      <SectionCard icon="bank-outline" title={t("admin.reservation_detail.financial")}>
        <InfoRow label={t("reservations.field_total_payment")} value={String(r.total_payment)} />
        <InfoRow label={t("reservations.field_actually_paid")} value={String(r.actually_paid)} />
      </SectionCard>

      {/* Transactions */}
      <SectionCard icon="receipt-text-outline" title={t("reservations.section_transactions")}>
        {tx.length === 0 ? (
          <Text style={adminStyles.statLabel}>{t("reservations.no_transactions")}</Text>
        ) : (
          tx.map((log) => (
            <View key={log.id} style={styles.txCard}>
              <Text style={styles.txPrimary}>
                #{log.id} · {log.transaction_type_name}
              </Text>
              <Text style={adminStyles.statLabel}>
                {formatCurrency(log.amount)} · {log.creation_date}
              </Text>
            </View>
          ))
        )}
      </SectionCard>

      {/* Technical (collapsed) */}
      <Pressable
        onPress={() => setTechnicalOpen((v) => !v)}
        style={[styles.techToggle, { flexDirection: rowDir }]}
        accessibilityRole="button"
      >
        <MaterialCommunityIcons name={technicalOpen ? "chevron-up" : "chevron-down"} size={22} color={colors.gray600} />
        <Text style={styles.techToggleText}>
          {technicalOpen ? t("admin.reservation_detail.hide_technical") : t("admin.reservation_detail.show_technical")}
        </Text>
      </Pressable>
      {technicalOpen ? (
        <View style={styles.sectionCard}>
          <InfoRow label={t("reservations.field_id")} value={String(r.id)} />
          <InfoRow label={t("reservations.field_user_id")} value={r.user_id != null ? String(r.user_id) : "—"} />
          <InfoRow label={t("reservations.field_room_id")} value={String(r.room_id)} />
          <InfoRow label={t("reservations.field_platform_id")} value={r.platform_id != null ? String(r.platform_id) : "—"} />
          <InfoRow label={t("reservations.field_confirmed_by")} value={r.confirmed_by ?? "—"} />
          <InfoRow label={t("reservations.field_canceled_by")} value={r.canceled_by ?? "—"} />
          <InfoRow label={t("reservations.field_cancelation_reason")} value={r.cancelation_reason ?? "—"} multiline />
          <InfoRow label={t("reservations.field_hold")} value={String(r.hold)} />
          <InfoRow label={t("reservations.field_holding_date")} value={r.holding_date ?? "—"} />
          <InfoRow label={t("reservations.field_held_by")} value={r.held_by ?? "—"} />
        </View>
      ) : null}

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
        <Button title={t("admin.reservation_detail.refresh_data")} variant="outline" onPress={() => refetch()} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: "center", alignItems: "center", padding: spacing[6] },
  errorTitle: { ...typography.base, marginTop: spacing[3], color: colors.gray700, textAlign: "center" },
  topRow: { alignItems: "center", marginBottom: spacing[4], gap: spacing[2] },
  backBtn: { padding: spacing[2] },
  iconPill: {
    padding: spacing[2],
    borderRadius: radius.full,
    backgroundColor: colors.gray100,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pageTitle: { ...typography.sm, fontWeight: "700", color: colors.gray600, textTransform: "uppercase" },
  pageRef: { ...typography.xl, fontWeight: "800", color: colors.gray900 },
  hero: {
    borderRadius: radius.xl,
    padding: spacing[4],
    marginBottom: spacing[4],
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heroBooking: {
    backgroundColor: "#003580",
    borderColor: "#00224d",
  },
  heroTop: { alignItems: "flex-start", gap: spacing[3], marginBottom: spacing[4] },
  heroOtaRow: { alignItems: "center", gap: spacing[2] },
  heroOtaTitle: { ...typography.xl, fontWeight: "800", color: colors.gray900 },
  heroOtaTitleOnDark: { color: "#fff" },
  heroOtaSub: { ...typography.sm, color: colors.gray600, marginTop: spacing[1] },
  heroOtaSubOnDark: { color: "#cbd5e1" },
  heroDirect: { ...typography.lg, fontWeight: "700", color: colors.gray800 },
  badgeCol: { gap: spacing[2], alignItems: "flex-end" },
  heroStats: { flexDirection: "row", flexWrap: "wrap", gap: spacing[3], justifyContent: "space-between" },
  heroStatsWide: { justifyContent: "flex-start", gap: spacing[6] },
  statBox: { minWidth: 96, gap: 4 },
  statLab: { ...typography.xs, fontWeight: "600", color: colors.gray600, textTransform: "uppercase" },
  statLabOnDark: { color: "#93c5fd" },
  statVal: { ...typography.lg, fontWeight: "800", color: colors.primary },
  statValSm: { ...typography.base },
  statValOnDark: { color: "#fff" },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing[4],
    marginBottom: spacing[3],
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionHead: { alignItems: "center", gap: spacing[2], marginBottom: spacing[3], paddingBottom: spacing[2], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  sectionTitle: { ...typography.lg, fontWeight: "700", color: colors.gray900, flex: 1 },
  infoRow: {
    marginBottom: spacing[3],
    flexWrap: "wrap",
    gap: spacing[1],
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  infoLabel: { ...typography.sm, color: colors.gray600, fontWeight: "600", maxWidth: "42%" },
  infoValue: { ...typography.base, color: colors.gray900, fontWeight: "600", flex: 1, textAlign: "right" },
  infoValueMulti: { textAlign: "left", flexBasis: "100%" },
  txCard: {
    paddingVertical: spacing[2],
    marginBottom: spacing[2],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  txPrimary: { ...typography.sm, fontWeight: "700", color: colors.gray900 },
  techToggle: {
    alignItems: "center",
    gap: spacing[2],
    paddingVertical: spacing[2],
    marginBottom: spacing[1],
  },
  techToggleText: { ...typography.sm, fontWeight: "600", color: colors.gray600 },
  actions: { marginTop: spacing[4], gap: spacing[3], flexWrap: "wrap" },
  chargesTitle: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.gray800,
    marginBottom: spacing[2],
  },
  chargeLine: {
    ...typography.sm,
    color: colors.gray700,
    marginBottom: spacing[1],
    lineHeight: 20,
  },
});
