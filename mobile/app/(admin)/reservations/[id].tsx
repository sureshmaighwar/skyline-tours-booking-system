/**
 * Admin reservation detail — card layout, OTA / Booking.com emphasis, collapsible technical fields.
 */
import React, { useEffect, useMemo, useState, useCallback } from "react";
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

import { normalizeAppLocale, type SupportedLocale } from "@/i18n";

import { Button, Badge, ConfirmDialog } from "@/components/ui";
import { EditReservationModal } from "@/components/admin/reservations/EditReservationModal";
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

const BCP47_BY_APP_LOCALE: Record<SupportedLocale, string> = {
  en: "en-US",
  de: "de-DE",
  fr: "fr-FR",
  es: "es-ES",
  ko: "ko-KR",
  ja: "ja-JP",
  "zh-Hans": "zh-CN",
  da: "da-DK",
  el: "el-GR",
  tr: "tr-TR",
  it: "it-IT",
  ru: "ru-RU",
};

function useLocale(): string {
  const { i18n } = useTranslation();
  const n = normalizeAppLocale(i18n.language);
  return BCP47_BY_APP_LOCALE[n] ?? "en-US";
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

/** Compact date for hero subtitle (e.g. Jun 1, 2026). */
function formatStayDateShort(iso: string, locale: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" });
  } catch {
    return iso;
  }
}

function nightCount(checkIn: string, checkOut: string): number {
  const a = new Date(`${checkIn}T12:00:00`).getTime();
  const b = new Date(`${checkOut}T12:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return 0;
  return Math.round((b - a) / (86400 * 1000));
}

function formatIsoDateTimeDisplay(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

/** Avoid float noise like 0.3500000000000003 in OTA charge lines. */
function formatOtaChargeAmount(amount: unknown): string {
  if (amount == null || amount === "") return "";
  const n = typeof amount === "number" ? amount : parseFloat(String(amount));
  if (!Number.isFinite(n)) return String(amount);
  const r = Math.round(n * 100) / 100;
  if (Number.isInteger(r)) return String(r);
  return r.toFixed(2);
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

/** Dense label-above-value cell for summary grids. */
function InfoCell({
  label,
  value,
  multiline,
  wide,
  compact,
}: {
  label: string;
  value: string;
  multiline?: boolean;
  /** Half-width when placed in a two-column row. */
  wide?: boolean;
  compact?: boolean;
}) {
  return (
    <View style={[styles.infoCell, wide && styles.infoCellHalf, compact && styles.infoCellCompact]}>
      <Text style={styles.infoCellLabel}>{label}</Text>
      <Text style={styles.infoCellValue} numberOfLines={multiline ? undefined : 4} selectable={multiline}>
        {value}
      </Text>
    </View>
  );
}

export default function AdminReservationDetailScreen() {
  const { id, manage } = useLocalSearchParams<{ id: string; manage?: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const locale = useLocale();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const isXlWide = width >= 920;
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  const [technicalOpen, setTechnicalOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const labelFor = useCallback((key: string, def: string) => t(key, { defaultValue: def }), [t]);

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

  const goToReservationsList = () => {
    router.replace("/(admin)/reservations");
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

  useEffect(() => {
    if (manage !== "1" || !r || r.canceled) return;
    setEditOpen(true);
    router.replace(`/(admin)/reservations/${id}`);
  }, [manage, r?.id, r?.canceled, id, router]);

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
        <Button title={t("common.back")} variant="outline" onPress={goToReservationsList} style={{ marginTop: 8 }} />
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

  const guestName = (() => {
    if (guest) {
      const parts = [guest.first_name, guest.middle_name, guest.last_name].filter(
        (x): x is string => typeof x === "string" && x.trim().length > 0
      );
      if (parts.length) return parts.join(" ");
    }
    return `${r.guest_first_name ?? ""} ${r.guest_last_name ?? ""}`.trim() || "—";
  })();
  const guestEmail = guest?.email || r.guest_email || "—";
  const guestPhone = guest?.phone || r.guest_phone || "—";
  const guestNationality = guest?.nationality?.trim() || r.ota_guest_country || "—";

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

  const roomNoDisplay = r.room?.room_number ?? String(r.room_id);
  const roomNameDisplay = r.room?.room_name ?? "—";
  const innerTwoCol = width >= 560;
  const payStatusLabel = t(`payment.status_${payRaw}`, { defaultValue: payRaw });

  const totalNum = parseFloat(String(r.total_payment ?? ""));
  const paidNum = parseFloat(String(r.actually_paid ?? ""));
  const balanceDue =
    Number.isFinite(totalNum) && Number.isFinite(paidNum)
      ? Math.max(0, Math.round((totalNum - paidNum) * 100) / 100)
      : null;

  const staySummaryCard = (
    <View style={styles.staySummaryCard}>
      <View style={[styles.staySummaryHead, { flexDirection: rowDir }]}>
        <MaterialCommunityIcons name="calendar-range" size={22} color={colors.primary} />
        <Text style={styles.staySummaryTitle}>
          {t("admin.reservation_detail.stay_summary", "Stay")}
        </Text>
      </View>
      <View style={[styles.staySummaryGrid, { flexDirection: rowDir }]}>
        <View style={styles.staySummaryCell}>
          <Text style={styles.staySummaryLabel}>{t("reservations.field_check_in")}</Text>
          <Text style={styles.staySummaryValue}>{formatStayDate(String(checkIn), locale)}</Text>
          <Text style={styles.staySummaryIso} selectable>
            {String(checkIn)}
          </Text>
        </View>
        <View style={styles.staySummaryCell}>
          <Text style={styles.staySummaryLabel}>{t("reservations.field_check_out")}</Text>
          <Text style={styles.staySummaryValue}>{formatStayDate(String(checkOut), locale)}</Text>
          <Text style={styles.staySummaryIso} selectable>
            {String(checkOut)}
          </Text>
        </View>
        <View style={styles.staySummaryCell}>
          <Text style={styles.staySummaryLabel}>{t("admin.reservation_detail.nights")}</Text>
          <Text style={styles.staySummaryValue}>{nights}</Text>
        </View>
      </View>
      {r.arrival_time ? (
        <View style={[styles.stayArrivalRow, { flexDirection: rowDir }]}>
          <MaterialCommunityIcons name="clock-outline" size={18} color={colors.gray600} />
          <Text style={styles.stayArrivalText}>
            {t("reservations.new_arrival_time", "Expected arrival")}: {r.arrival_time}
          </Text>
        </View>
      ) : null}
      {balanceDue != null && balanceDue > 0.004 ? (
        <View style={styles.stayBalanceBanner}>
          <Text style={styles.stayBalanceLabel}>{t("admin.reservation_detail.balance_due", "Balance due")}</Text>
          <Text style={styles.stayBalanceValue}>{formatCurrency(balanceDue)}</Text>
        </View>
      ) : balanceDue != null && balanceDue <= 0.004 && totalNum > 0 ? (
        <View style={[styles.stayBalanceBanner, styles.stayBalancePaid]}>
          <MaterialCommunityIcons name="check-circle-outline" size={18} color={colors.success} />
          <Text style={styles.stayBalancePaidText}>{t("admin.reservation_detail.fully_paid_banner", "Fully paid")}</Text>
        </View>
      ) : null}
      {r.manual_payment_method ? (
        <Text style={styles.stayPayMethod}>
          {t("reservations.new_payment_method", "Payment method")}: {r.manual_payment_method}
        </Text>
      ) : null}
    </View>
  );

  const bookingDetailsSection = (
    <SectionCard icon="clipboard-text-outline" title={t("admin.reservation_detail.section_booking")}>
      {innerTwoCol ? (
        <View style={[styles.infoGridRow, { flexDirection: rowDir }]}>
          <InfoCell
            wide
            label={t("reservations.field_check_in")}
            value={formatStayDate(String(checkIn), locale)}
          />
          <InfoCell
            wide
            label={t("reservations.field_check_out")}
            value={formatStayDate(String(checkOut), locale)}
          />
        </View>
      ) : (
        <>
          <InfoCell label={t("reservations.field_check_in")} value={formatStayDate(String(checkIn), locale)} />
          <InfoCell label={t("reservations.field_check_out")} value={formatStayDate(String(checkOut), locale)} />
        </>
      )}
      <InfoCell
        label={t("admin.reservation_detail.length_of_stay")}
        value={t("admin.reservation_detail.nights_count", { count: nights })}
      />
      {innerTwoCol ? (
        <View style={[styles.infoGridRow, { flexDirection: rowDir }]}>
          <InfoCell wide label={t("reservations.field_room_number")} value={String(roomNoDisplay)} />
          <InfoCell wide label={t("reservations.field_room_name")} value={roomNameDisplay} />
        </View>
      ) : (
        <>
          <InfoCell label={t("reservations.field_room_number")} value={String(roomNoDisplay)} />
          <InfoCell label={t("reservations.field_room_name")} value={roomNameDisplay} />
        </>
      )}
      <View style={styles.inCardDivider} />
      <Text style={styles.inCardSectionTitle}>{t("reservations.section_guest")}</Text>
      <InfoCell label={t("reservations.guest_full_name")} value={guestName} />
      {innerTwoCol ? (
        <View style={[styles.infoGridRow, { flexDirection: rowDir }]}>
          <InfoCell wide label={t("auth.email")} value={guestEmail} multiline />
          <InfoCell wide label={t("auth.phone")} value={guestPhone} />
        </View>
      ) : (
        <>
          <InfoCell label={t("auth.email")} value={guestEmail} multiline />
          <InfoCell label={t("auth.phone")} value={guestPhone} />
        </>
      )}
      <InfoCell label={t("profile.nationality", "Nationality")} value={guestNationality} />
      {r.guest_id_number ? (
        <InfoCell label={t("admin.reservation_detail.guest_id_doc")} value={r.guest_id_number} />
      ) : null}

      <View style={styles.inCardDivider} />
      <Text style={styles.inCardSectionTitle}>{t("admin.reservation_detail.financial")}</Text>
      {innerTwoCol ? (
        <View style={[styles.infoGridRow, { flexDirection: rowDir }]}>
          <InfoCell wide label={t("reservations.field_total_payment")} value={formatCurrency(r.total_payment)} />
          <InfoCell wide label={t("reservations.field_actually_paid")} value={formatCurrency(r.actually_paid)} />
        </View>
      ) : (
        <>
          <InfoCell label={t("reservations.field_total_payment")} value={formatCurrency(r.total_payment)} />
          <InfoCell label={t("reservations.field_actually_paid")} value={formatCurrency(r.actually_paid)} />
        </>
      )}
      {balanceDue != null ? (
        <InfoCell
          label={t("admin.reservation_detail.balance_due", "Balance due")}
          value={formatCurrency(balanceDue)}
        />
      ) : null}
    </SectionCard>
  );

  const otaSection =
    otaDisplay ? (
      <SectionCard icon="web" title={t("ota.section_title")}>
        <InfoRow label={t("ota.source")} value={otaDisplay} />
        <InfoRow label={t("ota.external_id")} value={r.ota_reservation_id ?? "—"} />
        {r.ota_booking_number_meta && r.ota_booking_number_meta !== (r.ota_reservation_id ?? "") ? (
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
        {r.ota_guest_address ? (
          <InfoRow label={t("ota.guest_address", "Address (Booking.com)")} value={r.ota_guest_address} multiline />
        ) : null}
        {r.ota_booked_by ? (
          <InfoRow label={t("ota.booked_by", "Booked by")} value={r.ota_booked_by} multiline />
        ) : null}
        {r.ota_import_payment_status ? (
          <InfoRow label={t("ota.import_payment_status", "Payment status (import)")} value={r.ota_import_payment_status} />
        ) : null}
        {r.ota_import_payment_method ? (
          <InfoRow label={t("ota.import_payment_method", "Payment method (import)")} value={r.ota_import_payment_method} />
        ) : null}
        {r.ota_import_remarks ? (
          <InfoRow label={t("ota.import_remarks", "Remarks (import)")} value={r.ota_import_remarks} multiline />
        ) : null}
        {r.ota_travel_purpose ? (
          <InfoRow label={t("ota.travel_purpose", "Travel purpose")} value={r.ota_travel_purpose} />
        ) : null}
        {r.ota_device ? <InfoRow label={t("ota.device", "Device")} value={r.ota_device} /> : null}
        {r.ota_persons ? <InfoRow label={t("ota.persons_total", "Persons")} value={r.ota_persons} /> : null}
        {r.ota_children_ages ? (
          <InfoRow label={t("ota.children_ages", "Children's ages")} value={r.ota_children_ages} />
        ) : null}
        {(r.ota_commission_percent || r.ota_commission_amount) ? (
          <InfoRow
            label={t("ota.commission_detail", "Commission")}
            value={[r.ota_commission_percent, r.ota_commission_amount].filter(Boolean).join(" · ") || "—"}
          />
        ) : null}
        {r.creation_date ? (
          <InfoRow
            label={t("admin.reservation_detail.record_created", "Record created")}
            value={formatIsoDateTimeDisplay(String(r.creation_date), locale)}
          />
        ) : null}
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
        {r.ota_synced_at ? <InfoRow label={t("ota.synced_at")} value={r.ota_synced_at} multiline /> : null}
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
    ) : null;

  const transactionsSection = (
    <SectionCard icon="receipt" title={t("reservations.section_transactions")}>
      {tx.length === 0 ? (
        <View style={styles.txEmpty}>
          <MaterialCommunityIcons name="file-document-outline" size={40} color={colors.gray300} />
          <Text style={styles.txEmptyTitle}>{t("reservations.no_transactions")}</Text>
          <Text style={styles.txEmptyHint}>{t("admin.reservation_detail.transactions_empty_hint")}</Text>
        </View>
      ) : (
        tx.map((log) => (
          <View key={log.id} style={styles.txCard}>
            <Text style={styles.txPrimary}>
              #{log.id} · {log.transaction_type_name}
            </Text>
            <Text style={adminStyles.statLabel}>
              {formatCurrency(log.amount)} · {log.creation_date}
            </Text>
            {log.payment_method ? (
              <Text style={styles.txLine}>{t("reservations.new_payment_method", "Payment method")}: {log.payment_method}</Text>
            ) : null}
            {log.transaction_status ? (
              <Text style={styles.txLine}>{t("payment.status", "Status")}: {log.transaction_status}</Text>
            ) : null}
            {log.payment_reference ? (
              <Text style={styles.txLine} selectable>
                {t("payment.reference", "Reference")}: {log.payment_reference}
              </Text>
            ) : null}
          </View>
        ))
      )}
    </SectionCard>
  );

  return (
    <View style={styles.screenRoot}>
      <ScrollView
        style={adminStyles.screen}
        contentContainerStyle={[adminStyles.scrollContent, styles.scrollInnerMax, { paddingBottom: spacing[10] }]}
      >
      <View style={styles.detailShell}>
      <View style={[styles.topRow, { flexDirection: rowDir }]}>
        <Pressable onPress={goToReservationsList} style={styles.backBtn} accessibilityRole="button">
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
          <View style={{ flex: 1, minWidth: 0 }}>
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
            {guestName !== "—" ? (
              <Text style={[styles.heroGuestName, isBooking && styles.heroGuestNameOnDark]} numberOfLines={2}>
                {guestName}
              </Text>
            ) : null}
            <Text style={[styles.heroMetaLine, isBooking && styles.heroMetaLineOnDark]} numberOfLines={3}>
              {formatStayDateShort(String(checkIn), locale)} → {formatStayDateShort(String(checkOut), locale)}
              {" · "}
              {t("admin.reservation_detail.nights_count", { count: nights })}
              {" · "}
              {t("admin.reservation_detail.hero_room_prefix")} {roomNoDisplay}
            </Text>
          </View>
          <View style={styles.badgeCol}>
            <Badge variant={statusVariant} size="md">
              {t(`reservations.status_${statusRaw}`, { defaultValue: statusRaw })}
            </Badge>
            <Badge variant={payVariant} size="md">
              {payStatusLabel}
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
            <Text style={[styles.statLab, isBooking && styles.statLabOnDark]}>{t("admin.reservation_detail.stat_payment")}</Text>
            <Text style={[styles.statVal, styles.statValSm, isBooking && styles.statValOnDark]}>{payStatusLabel}</Text>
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

      {staySummaryCard}

      {isXlWide ? (
        <View style={[styles.detailColumns, { flexDirection: rowDir }]}>
          <View style={styles.detailCol}>
            {bookingDetailsSection}
          </View>
          <View style={styles.detailCol}>
            {otaSection}
            {transactionsSection}
          </View>
        </View>
      ) : (
        <>
          {bookingDetailsSection}
          {otaSection}
          {transactionsSection}
        </>
      )}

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
        <View style={[styles.sectionCard, styles.technicalCard]}>
          <View
            style={[styles.technicalGrid, isWide && styles.technicalGridWide, { flexDirection: isWide ? rowDir : "column" }]}
          >
            <InfoCell compact wide={isWide} label={t("reservations.field_id")} value={String(r.id)} />
            <InfoCell compact wide={isWide} label={t("reservations.field_user_id")} value={r.user_id != null ? String(r.user_id) : "—"} />
            <InfoCell compact wide={isWide} label={t("reservations.field_room_id")} value={String(r.room_id)} />
            <InfoCell compact wide={isWide} label={t("reservations.field_platform_id")} value={r.platform_id != null ? String(r.platform_id) : "—"} />
            <InfoCell compact wide={isWide} label={t("reservations.field_confirmed_by")} value={r.confirmed_by ?? "—"} />
            <InfoCell compact wide={isWide} label={t("reservations.field_canceled_by")} value={r.canceled_by ?? "—"} />
            <InfoCell compact wide={isWide} label={t("reservations.field_hold")} value={String(r.hold)} />
            <InfoCell compact wide={isWide} label={t("reservations.field_holding_date")} value={r.holding_date ?? "—"} />
            <InfoCell compact wide={isWide} label={t("reservations.field_held_by")} value={r.held_by ?? "—"} />
            {!r.hold ? (
              <View style={styles.technicalFull}>
                <Text style={styles.holdHint}>
                  {t(
                    "admin.reservation_detail.hold_fields_hint",
                    "Hold date and “Held by” appear only when this reservation is on hold."
                  )}
                </Text>
              </View>
            ) : null}
            <View style={styles.technicalFull}>
              <InfoCell compact label={t("reservations.field_cancelation_reason")} value={r.cancelation_reason ?? "—"} multiline />
            </View>
          </View>
        </View>
      ) : null}

      <View style={[styles.actions, { flexDirection: rowDir }]}>
        {!r.canceled && (
          <Button
            title={t("common.edit", "Edit")}
            variant="outline"
            onPress={() => setEditOpen(true)}
          />
        )}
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
            onPress={() => setCancelConfirmOpen(true)}
            isLoading={statusMutation.isPending}
          />
        )}
        <Button title={t("admin.reservation_detail.refresh_data")} variant="outline" onPress={() => refetch()} />
      </View>
      </View>
      </ScrollView>
      <EditReservationModal
      visible={editOpen}
      reservation={r}
      onClose={() => setEditOpen(false)}
      onSaved={() => {
        invalidate();
        setEditOpen(false);
        Alert.alert(labelFor("common.success", "Success"), labelFor("reservations.edit_success", "Reservation updated"));
      }}
      labelFor={labelFor}
    />
    <ConfirmDialog
      visible={cancelConfirmOpen}
      title={t("reservations.cancel_confirm_title")}
      message={t("reservations.cancel_confirm_body")}
      confirmLabel={t("reservations.action_cancel")}
      cancelLabel={t("common.cancel")}
      variant="danger"
      onCancel={() => setCancelConfirmOpen(false)}
      onConfirm={() => {
        setCancelConfirmOpen(false);
        statusMutation.mutate("cancelled");
      }}
    />
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: { flex: 1, width: "100%", alignSelf: "stretch" },
  scrollInnerMax: {
    maxWidth: 1180,
    width: "100%",
    alignSelf: "center",
  },
  staySummaryCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing[4],
    marginBottom: spacing[3],
    borderWidth: 1,
    borderColor: colors.border,
  },
  staySummaryHead: { alignItems: "center", gap: spacing[2], marginBottom: spacing[3] },
  staySummaryTitle: { ...typography.lg, fontWeight: "800", color: colors.gray900 },
  staySummaryGrid: { flexWrap: "wrap", gap: spacing[3], justifyContent: "space-between" },
  staySummaryCell: { flex: 1, minWidth: 100 },
  staySummaryLabel: { ...typography.xs, fontWeight: "700", color: colors.gray500, marginBottom: 4 },
  staySummaryValue: { ...typography.base, fontWeight: "700", color: colors.gray900 },
  staySummaryIso: { ...typography.xs, color: colors.gray500, marginTop: 2 },
  stayArrivalRow: { alignItems: "center", gap: spacing[2], marginTop: spacing[2] },
  stayArrivalText: { ...typography.sm, color: colors.gray700, flex: 1 },
  stayBalanceBanner: {
    marginTop: spacing[3],
    padding: spacing[3],
    borderRadius: radius.md,
    backgroundColor: "rgba(234, 179, 8, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(202, 138, 4, 0.45)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing[2],
  },
  stayBalanceLabel: { ...typography.sm, fontWeight: "700", color: colors.gray800 },
  stayBalanceValue: { ...typography.lg, fontWeight: "800", color: colors.gray900 },
  stayBalancePaid: {
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderColor: "rgba(16, 185, 129, 0.4)",
    gap: spacing[2],
    flexDirection: "row",
    alignItems: "center",
  },
  stayBalancePaidText: { ...typography.sm, fontWeight: "700", color: colors.gray800 },
  stayPayMethod: { ...typography.sm, color: colors.gray600, marginTop: spacing[2] },
  holdHint: { ...typography.xs, color: colors.gray500, fontStyle: "italic", marginBottom: spacing[2] },
  detailShell: {
    width: "100%",
  },
  detailColumns: {
    gap: spacing[4],
    alignItems: "flex-start",
    width: "100%",
  },
  detailCol: {
    flex: 1,
    minWidth: 0,
    width: "100%",
  },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", padding: spacing[6] },
  errorTitle: { ...typography.base, marginTop: spacing[3], color: colors.gray700, textAlign: "center" },
  manageBanner: {
    alignItems: "flex-start",
    gap: spacing[2],
    padding: spacing[3],
    marginBottom: spacing[3],
    borderRadius: radius.md,
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "rgba(37, 99, 235, 0.25)",
  },
  manageBannerText: { ...typography.sm, color: colors.gray800, flex: 1, lineHeight: 20 },
  manageBannerDismiss: { ...typography.sm, fontWeight: "700", color: colors.primary },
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
  heroTop: { alignItems: "flex-start", gap: spacing[3], marginBottom: spacing[3] },
  heroOtaRow: { alignItems: "center", gap: spacing[2] },
  heroOtaTitle: { ...typography.xl, fontWeight: "800", color: colors.gray900 },
  heroOtaTitleOnDark: { color: "#fff" },
  heroOtaSub: { ...typography.sm, color: colors.gray600, marginTop: spacing[1] },
  heroOtaSubOnDark: { color: "#cbd5e1" },
  heroDirect: { ...typography.lg, fontWeight: "700", color: colors.gray800 },
  heroGuestName: {
    ...typography.xl,
    fontWeight: "800",
    color: colors.gray900,
    marginTop: spacing[2],
    letterSpacing: -0.3,
  },
  heroGuestNameOnDark: { color: "#fff" },
  heroMetaLine: {
    ...typography.sm,
    color: colors.gray600,
    marginTop: spacing[1],
    lineHeight: 20,
  },
  heroMetaLineOnDark: { color: "#cbd5e1" },
  badgeCol: { gap: spacing[2], alignItems: "flex-end" },
  heroStats: { flexDirection: "row", flexWrap: "wrap", gap: spacing[3], justifyContent: "space-between" },
  heroStatsWide: { justifyContent: "flex-start", gap: spacing[6] },
  statBox: { minWidth: 96, gap: 4 },
  statLab: { ...typography.xs, fontWeight: "600", color: colors.gray600 },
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
  infoGridRow: {
    gap: spacing[3],
    alignItems: "flex-start",
    width: "100%",
    marginBottom: spacing[1],
  },
  infoCell: {
    marginBottom: spacing[3],
    width: "100%",
  },
  infoCellHalf: {
    flex: 1,
    minWidth: 0,
    marginBottom: spacing[3],
  },
  infoCellCompact: {
    marginBottom: spacing[2],
  },
  technicalCard: {
    paddingVertical: spacing[3],
  },
  technicalGrid: {
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: spacing[1],
    width: "100%",
  },
  technicalGridWide: {
    gap: spacing[2],
  },
  technicalFull: {
    width: "100%",
    flexBasis: "100%",
  },
  infoCellLabel: {
    ...typography.xs,
    fontWeight: "600",
    color: colors.gray500,
    marginBottom: 4,
    letterSpacing: 0.2,
  },
  infoCellValue: {
    ...typography.base,
    fontWeight: "600",
    color: colors.gray900,
  },
  inCardDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginVertical: spacing[3],
  },
  inCardSectionTitle: {
    ...typography.xs,
    fontWeight: "700",
    color: colors.gray500,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: spacing[2],
  },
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
  txLine: { ...typography.xs, color: colors.gray700, marginTop: 4 },
  txEmpty: {
    alignItems: "center",
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[2],
    gap: spacing[1],
  },
  txEmptyTitle: { ...typography.sm, fontWeight: "600", color: colors.gray600, textAlign: "center" },
  txEmptyHint: { ...typography.xs, color: colors.gray500, textAlign: "center", lineHeight: 18, maxWidth: 280 },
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
