/**
 * Admin Reports — professional setup + preview layout (responsive two-column on wide web).
 */
import React, { useState, useMemo, useEffect, useCallback } from "react";

import {
  View,
  Text,
  ScrollView,
  Pressable,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
  Platform,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import {
  startOfDay,
  endOfDay,
  subDays,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  format,
} from "date-fns";
import { useTranslation } from "react-i18next";

import { ReportColumnGrid, getColumnsForReportType } from "@/components/admin";
import { buildReportPreviewRows } from "@/components/admin/reportPreviewRows";
import type { ReportColumnDef, ReportType } from "@/components/admin";
import { Button, Toast } from "@/components/ui";
import { MessageDialog } from "@/components/ui/MessageDialog";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors, spacing, radius, typography, shadows } from "@/components/ui/theme";
import {
  getRevenueReport,
  getOccupancyReport,
  getCustomersReport,
  exportReport,
  downloadAdminExport,
  buildCustomersReportCsv,
  getAdminUserTypes,
  getAdminReservations,
  getAdminCustomers,
} from "@/services/admin.service";
import { transactionsService } from "@/services/transactions.service";
import { adminStyles } from "@/styles/adminStyles";
import { formatCurrency } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errorHandler";

const REPORT_COLUMNS_STORAGE_KEY = "report_columns_";

const REPORT_TYPES: ReportType[] = ["revenue", "occupancy", "customers", "reservations", "transactions"];

type DatePresetId =
  | "today"
  | "yesterday"
  | "last_7_days"
  | "this_month"
  | "last_month"
  | "this_year";

const DATE_PRESET_ORDER: DatePresetId[] = [
  "today",
  "yesterday",
  "last_7_days",
  "this_month",
  "last_month",
  "this_year",
];

const EXPORT_FORMATS = ["pdf", "csv", "excel"] as const;

const REPORT_ICONS: Record<ReportType, keyof typeof MaterialCommunityIcons.glyphMap> = {
  revenue: "cash-multiple",
  occupancy: "chart-line",
  customers: "account-group",
  reservations: "calendar-check",
  bookings: "calendar-clock",
  transactions: "swap-horizontal",
  employees: "account-tie",
};

function getDateRangeFromPreset(preset: DatePresetId): { start_date: string; end_date: string } {
  const now = new Date();
  let start: Date;
  let end: Date;
  switch (preset) {
    case "today":
      start = startOfDay(now);
      end = endOfDay(now);
      break;
    case "yesterday":
      start = startOfDay(subDays(now, 1));
      end = endOfDay(subDays(now, 1));
      break;
    case "last_7_days":
      start = startOfDay(subDays(now, 6));
      end = endOfDay(now);
      break;
    case "this_month":
      start = startOfMonth(now);
      end = endOfMonth(now);
      break;
    case "last_month":
      start = startOfMonth(subDays(now, 1));
      end = endOfMonth(subDays(now, 1));
      break;
    case "this_year":
      start = startOfYear(now);
      end = endOfYear(now);
      break;
    default:
      start = startOfMonth(now);
      end = endOfMonth(now);
  }
  return {
    start_date: format(start, "yyyy-MM-dd"),
    end_date: format(end, "yyyy-MM-dd"),
  };
}

function ExportIcon({ fmt }: { fmt: (typeof EXPORT_FORMATS)[number] }) {
  const name =
    fmt === "pdf" ? "file-pdf-box" : fmt === "csv" ? "file-delimited-outline" : "microsoft-excel";
  return <MaterialCommunityIcons name={name} size={18} color={colors.primary} />;
}

function ReportLivePreviewTable({
  columns,
  rows,
  emptyMessage,
  hint,
  rowDir,
}: {
  columns: ReportColumnDef[];
  rows: Record<string, string>[];
  emptyMessage: string;
  hint: string;
  rowDir: "row" | "row-reverse";
}) {
  if (columns.length === 0) {
    return (
      <View style={livePreviewStyles.empty}>
        <MaterialCommunityIcons name="table-large" size={36} color={colors.gray300} />
        <Text style={livePreviewStyles.emptyText}>{emptyMessage}</Text>
      </View>
    );
  }
  return (
    <View style={livePreviewStyles.tableWrap}>
      <Text style={livePreviewStyles.hint}>{hint}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={livePreviewStyles.hScroll}>
        <View style={livePreviewStyles.tableInner}>
          <View style={[livePreviewStyles.trHead, { flexDirection: rowDir }]}>
            {columns.map((c) => (
              <View key={c.id} style={livePreviewStyles.th}>
                <Text style={livePreviewStyles.thText} numberOfLines={2}>
                  {c.label}
                </Text>
              </View>
            ))}
          </View>
          {rows.length === 0 ? (
            <Text style={livePreviewStyles.rowEmpty}>{emptyMessage}</Text>
          ) : (
            rows.map((row, ri) => (
              <View
                key={`r-${ri}`}
                style={[livePreviewStyles.tr, { flexDirection: rowDir }, ri % 2 === 1 ? livePreviewStyles.trAlt : null]}
              >
                {columns.map((c) => (
                  <View key={c.id} style={livePreviewStyles.td}>
                    <Text style={livePreviewStyles.tdText} numberOfLines={4}>
                      {row[c.id] ?? "—"}
                    </Text>
                  </View>
                ))}
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const livePreviewStyles = StyleSheet.create({
  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing[6],
    paddingHorizontal: spacing[4],
    backgroundColor: colors.gray50,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
  },
  emptyText: {
    ...typography.sm,
    color: colors.gray500,
    textAlign: "center",
    marginTop: spacing[2],
    maxWidth: 280,
  },
  tableWrap: {
    borderRadius: radius.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  hint: {
    ...typography.xs,
    fontWeight: "600",
    color: colors.gray500,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    backgroundColor: colors.gray50,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  hScroll: {
    maxHeight: 320,
  },
  tableInner: {
    minWidth: 280,
  },
  trHead: {
    backgroundColor: "#172554",
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[1],
    ...(Platform.OS === "web"
      ? ({
          boxShadow: "inset 0 -1px 0 rgba(255,255,255,0.12)",
        } as object)
      : {}),
  },
  th: {
    width: 128,
    paddingHorizontal: spacing[2],
    justifyContent: "center",
  },
  thText: {
    ...typography.xs,
    fontWeight: "800",
    fontStyle: "italic",
    color: colors.white,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  tr: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[1],
  },
  trAlt: {
    backgroundColor: "#f8fafc",
  },
  td: {
    width: 128,
    paddingHorizontal: spacing[2],
    justifyContent: "center",
  },
  tdText: {
    ...typography.xs,
    fontWeight: "500",
    color: colors.gray800,
    lineHeight: 18,
  },
  rowEmpty: {
    ...typography.sm,
    color: colors.gray500,
    padding: spacing[4],
    textAlign: "center",
  },
});

export default function AdminReportsScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isWide = width >= 920;
  const [reportType, setReportType] = useState<ReportType>("revenue");
  const [datePreset, setDatePreset] = useState<DatePresetId>("this_month");
  const [exportFormat, setExportFormat] = useState<(typeof EXPORT_FORMATS)[number]>("csv");
  const [selectedColumnIdsByType, setSelectedColumnIdsByType] = useState<Record<string, string[]>>({});
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<{ message: string; variant: "error" | "success" } | null>(null);
  const [exportErrorDialog, setExportErrorDialog] = useState<{ title: string; message: string } | null>(null);
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  const chipScrollContentStyle = useMemo(
    () => [styles.chipScroll, isRTL ? ({ flexDirection: "row-reverse" } as const) : ({ flexDirection: "row" } as const)],
    [isRTL]
  );

  const dateRange = useMemo(() => getDateRangeFromPreset(datePreset), [datePreset]);
  const rangeDisplay = useMemo(
    () =>
      t("reports.range_display", {
        start: dateRange.start_date,
        end: dateRange.end_date,
      }),
    [t, dateRange.start_date, dateRange.end_date]
  );

  const columns = useMemo(() => getColumnsForReportType(reportType), [reportType]);
  const defaultColumnIds = useMemo(() => columns.map((c) => c.id), [columns]);
  const selectedIds = useMemo(
    () => selectedColumnIdsByType[reportType] ?? defaultColumnIds,
    [reportType, selectedColumnIdsByType, defaultColumnIds]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(REPORT_COLUMNS_STORAGE_KEY + reportType);
        if (cancelled) return;
        if (raw) {
          const parsed = JSON.parse(raw) as string[];
          const valid = parsed.filter((id) => defaultColumnIds.includes(id));
          if (valid.length > 0) {
            setSelectedColumnIdsByType((prev) => ({ ...prev, [reportType]: valid }));
          }
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reportType, defaultColumnIds]);

  const handleApplyColumns = useCallback(
    (ids: string[]) => {
      setSelectedColumnIdsByType((prev) => ({ ...prev, [reportType]: ids }));
      AsyncStorage.setItem(REPORT_COLUMNS_STORAGE_KEY + reportType, JSON.stringify(ids)).catch(() => {});
    },
    [reportType]
  );

  const runExport = useCallback(
    async (columnIds: string[]) => {
      setExporting(true);
      const { start_date, end_date } = dateRange;
      try {
        const apiReportType =
          reportType === "reservations" || reportType === "bookings" ? "reservations" : reportType;
        const blob = await exportReport({
          format: exportFormat,
          report_type: apiReportType,
          start_date,
          end_date,
          columns: columnIds.length ? columnIds : undefined,
        });
        setToast({ message: t("reports.export_success"), variant: "success" });
        const ext = exportFormat === "excel" ? "xlsx" : exportFormat;
        const mime =
          exportFormat === "excel"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : exportFormat === "pdf"
              ? "application/pdf"
              : "text/csv";
        await downloadAdminExport(blob as Blob | ArrayBuffer, `report_${reportType}_${start_date}_${end_date}.${ext}`, mime);
      } catch (err: unknown) {
        setExportErrorDialog({
          title: t("reports.export_error_title"),
          message: getErrorMessage(err),
        });
      } finally {
        setExporting(false);
      }
    },
    [reportType, exportFormat, dateRange, t]
  );

  const handleGenerateReport = useCallback(() => {
    const ids = selectedColumnIdsByType[reportType] ?? defaultColumnIds;
    if (ids.length === 0) {
      setToast({
        message: t("reports.select_at_least_one_column", { defaultValue: "Select at least one column." }),
        variant: "error",
      });
      return;
    }
    runExport(ids);
  }, [reportType, selectedColumnIdsByType, defaultColumnIds, runExport, t]);

  const { data: revenue, isLoading: revLoading } = useQuery({
    queryKey: ["admin", "reports", "revenue", dateRange.start_date, dateRange.end_date],
    queryFn: () =>
      getRevenueReport({
        start_date: dateRange.start_date,
        end_date: dateRange.end_date,
      }),
    enabled: reportType === "revenue",
  });
  const { data: occupancy, isLoading: occLoading } = useQuery({
    queryKey: ["admin", "reports", "occupancy", dateRange.start_date, dateRange.end_date],
    queryFn: () =>
      getOccupancyReport({
        start_date: dateRange.start_date,
        end_date: dateRange.end_date,
      }),
    enabled: reportType === "occupancy",
  });
  const { data: customers, isLoading: custLoading } = useQuery({
    queryKey: ["admin", "reports", "customers", dateRange.start_date, dateRange.end_date],
    queryFn: () =>
      getCustomersReport({
        start_date: dateRange.start_date,
        end_date: dateRange.end_date,
      }),
    enabled: reportType === "customers",
  });

  const { data: userTypesPage } = useQuery({
    queryKey: ["admin", "reports", "user-types-counts"],
    queryFn: () => getAdminUserTypes({ page_size: 100 }),
    enabled: reportType === "customers",
  });

  const { data: txPage, isLoading: txLoading } = useQuery({
    queryKey: ["admin", "reports", "transactions-sample", dateRange.start_date, dateRange.end_date],
    queryFn: () =>
      transactionsService.getAll({
        page_size: 15,
        date_start: dateRange.start_date,
        date_end: dateRange.end_date,
      }),
    enabled: reportType === "transactions",
  });

  const { data: resvPreviewPage, isLoading: resvPreviewLoading } = useQuery({
    queryKey: ["admin", "reports", "reservations-preview", dateRange.start_date, dateRange.end_date],
    queryFn: () =>
      getAdminReservations({
        page_size: 12,
        check_in_from: dateRange.start_date,
        check_in_to: dateRange.end_date,
      }),
    enabled: reportType === "reservations" || reportType === "bookings" || reportType === "revenue",
  });

  const { data: customersPreviewPage, isLoading: customersPreviewLoading } = useQuery({
    queryKey: ["admin", "reports", "customers-preview-directory"],
    queryFn: () => getAdminCustomers({ page_size: 15, ordering: "-created_at" }),
    enabled: reportType === "customers",
  });

  const exportCustomersCsv = useCallback(async () => {
    if (!customers) return;
    setExporting(true);
    try {
      const csv = buildCustomersReportCsv(customers);
      await downloadAdminExport(csv, `customers_summary_${dateRange.start_date}.csv`, "text/csv");
      setToast({ message: t("reports.export_success"), variant: "success" });
    } catch (err: unknown) {
      setExportErrorDialog({
        title: t("reports.export_error_title"),
        message: getErrorMessage(err),
      });
    } finally {
      setExporting(false);
    }
  }, [customers, dateRange.start_date, t]);

  const loading =
    revLoading ||
    occLoading ||
    custLoading ||
    (reportType === "transactions" && txLoading) ||
    ((reportType === "reservations" || reportType === "bookings" || reportType === "revenue") && resvPreviewLoading) ||
    (reportType === "customers" && customersPreviewLoading);

  const previewRows = useMemo(
    () =>
      buildReportPreviewRows(
        reportType,
        {
          revenue: reportType === "revenue" ? revenue : undefined,
          occupancy: reportType === "occupancy" ? occupancy : undefined,
          customers: reportType === "customers" ? customers : undefined,
          reservations:
            reportType === "reservations" || reportType === "bookings" ? resvPreviewPage?.results : undefined,
          revenueReservations: reportType === "revenue" ? resvPreviewPage?.results : undefined,
          customerDirectory: reportType === "customers" ? customersPreviewPage?.results : undefined,
          transactions: reportType === "transactions" ? txPage?.results : undefined,
        },
        12
      ),
    [reportType, revenue, occupancy, customers, resvPreviewPage, customersPreviewPage, txPage]
  );

  const visiblePreviewColumns = useMemo(
    () => columns.filter((c) => selectedIds.includes(c.id)),
    [columns, selectedIds]
  );

  const reportTypeLabel = (r: ReportType) =>
    r === "revenue"
      ? t("reports.revenue")
      : r === "occupancy"
        ? t("reports.occupancy")
        : r === "customers"
          ? t("reports.customers")
          : r === "transactions"
            ? t("reports.transactions")
            : t("reports.reservations");

  const presetLabel = (id: DatePresetId) =>
    t(`reports.preset_${id}`, {
      defaultValue: id.replace(/_/g, " "),
    });

  const setupCard = (
    <View style={styles.setupCard}>
      <Text style={styles.setupCardTitle}>{t("reports.section_setup")}</Text>

      <Text style={styles.fieldLabel}>{t("reports.report_type")}</Text>
      <Text style={styles.scrollHint}>{t("reports.scroll_types_hint")}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={chipScrollContentStyle}
        style={styles.typeScroll}
      >
        {REPORT_TYPES.map((r) => {
          const active = reportType === r;
          return (
            <Pressable
              key={r}
              onPress={() => setReportType(r)}
              style={[styles.typeChip, active && styles.typeChipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <MaterialCommunityIcons
                name={REPORT_ICONS[r]}
                size={18}
                color={active ? colors.white : colors.primary}
              />
              <Text style={[styles.typeChipText, active && styles.typeChipTextActive]} numberOfLines={1}>
                {reportTypeLabel(r)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.fieldRow}>
        <Text style={styles.fieldLabel}>{t("reports.period_label")}</Text>
        <Text style={styles.rangePill}>{rangeDisplay}</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={chipScrollContentStyle}
      >
        {DATE_PRESET_ORDER.map((id) => {
          const active = datePreset === id;
          return (
            <Pressable
              key={id}
              onPress={() => setDatePreset(id)}
              style={[styles.presetChip, active && styles.presetChipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>{presetLabel(id)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.columnSection}>
        <View style={[styles.columnSectionHead, { flexDirection: rowDir }]}>
          <MaterialCommunityIcons name="view-grid-plus" size={22} color={colors.primary} />
          <View style={styles.columnSectionTitles}>
            <Text style={styles.columnSectionTitle}>{t("reports.column_selection")}</Text>
            <Text style={styles.columnSectionSubtitle}>{t("reports.columns_hint")}</Text>
          </View>
        </View>
        <ReportColumnGrid
          columns={columns}
          selectedIds={selectedIds}
          onSelectedIdsChange={handleApplyColumns}
          searchPlaceholder={t("reports.search_columns")}
          selectAllLabel={t("reports.select_all")}
          deselectAllLabel={t("reports.deselect_all")}
          selectedSummary={t("reports.columns_selected", { n: selectedIds.length, total: columns.length })}
          noResultsLabel={t("reports.no_column_match")}
        />
      </View>

      <Text style={[styles.fieldLabel, styles.fieldLabelSpaced]}>{t("reports.export_format")}</Text>
      <View style={[styles.exportRow, { flexDirection: rowDir }]}>
        {EXPORT_FORMATS.map((fmt) => {
          const active = exportFormat === fmt;
          return (
            <Pressable
              key={fmt}
              onPress={() => setExportFormat(fmt)}
              style={[styles.exportOption, active && styles.exportOptionActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <ExportIcon fmt={fmt} />
              <Text style={[styles.exportOptionText, active && styles.exportOptionTextActive]}>
                {t(`export.${fmt}`, { defaultValue: fmt.toUpperCase() })}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Button
        title={t("reports.generate")}
        variant="primary"
        size="md"
        onPress={handleGenerateReport}
        disabled={exporting || selectedIds.length === 0}
        style={styles.generateBtn}
      />
      {reportType === "customers" && customers ? (
        <Button
          title={t("reports.export_customers_csv")}
          variant="outline"
          size="sm"
          onPress={() => exportCustomersCsv()}
          disabled={exporting}
          style={styles.secondaryBtn}
        />
      ) : null}
      {exporting ? <ActivityIndicator size="small" color={colors.primary} style={styles.spinner} /> : null}
    </View>
  );

  const previewContent = loading ? (
    <ActivityIndicator size="large" color={colors.primary} style={styles.previewLoading} />
  ) : (
    <FadeInViewDelayed>
      <View style={styles.previewCard}>
        <Text style={styles.previewCardTitle}>{t("reports.section_preview")}</Text>

        {reportType === "revenue" && revenue ? (
          <View style={[styles.statRow, { flexDirection: rowDir }]}>
            <View style={styles.statTile}>
              <MaterialCommunityIcons name="cash" size={22} color={colors.primary} />
              <Text style={styles.statTileValue}>{formatCurrency(revenue.total_revenue ?? 0)}</Text>
              <Text style={styles.statTileLabel}>{t("reports.overall_revenue")}</Text>
            </View>
            <View style={styles.statTile}>
              <MaterialCommunityIcons name="calendar-check" size={22} color={colors.secondary} />
              <Text style={styles.statTileValue}>{revenue.reservation_count ?? revenue.booking_count ?? 0}</Text>
              <Text style={styles.statTileLabel}>{t("reports.reservation_count")}</Text>
            </View>
          </View>
        ) : reportType === "occupancy" && occupancy ? (
          <View style={styles.statTile}>
            <MaterialCommunityIcons name="chart-line" size={22} color={colors.primary} />
            <Text style={styles.statTileValue}>{occupancy.overall_occupancy_rate ?? 0}%</Text>
            <Text style={styles.statTileLabel}>{t("reports.overall_occupancy")}</Text>
          </View>
        ) : reportType === "customers" && customers ? (
          <>
            <View style={[styles.statRow, { flexDirection: rowDir }]}>
              <View style={styles.statTile}>
                <MaterialCommunityIcons name="account-plus" size={22} color={colors.primary} />
                <Text style={styles.statTileValue}>{customers.new_customers_count ?? 0}</Text>
                <Text style={styles.statTileLabel}>{t("reports.new_customers")}</Text>
              </View>
              <View style={styles.statTile}>
                <MaterialCommunityIcons name="account-check" size={22} color={colors.secondary} />
                <Text style={styles.statTileValue}>{customers.returning_customers_count ?? 0}</Text>
                <Text style={styles.statTileLabel}>{t("reports.returning_customers")}</Text>
              </View>
            </View>
            {userTypesPage?.results?.length ? (
              <View style={styles.previewSection}>
                <Text style={styles.previewSectionTitle}>{t("reports.user_types_breakdown")}</Text>
                {userTypesPage.results.map((ut) => (
                  <View key={ut.id} style={[styles.listRow, { flexDirection: rowDir }]}>
                    <Text style={styles.listRowLabel}>{ut.type}</Text>
                    <Text style={styles.listRowValue}>{ut.user_count ?? 0}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {customers.top_customers?.length ? (
              <View style={styles.previewSection}>
                <Text style={styles.previewSectionTitle}>{t("reports.top_customers")}</Text>
                {customers.top_customers
                  .slice(0, 5)
                  .map((c: { user_id?: string; email?: string; total_spent?: string }) => (
                    <Text key={c.user_id} style={styles.listMuted}>
                      {c.email} · {formatCurrency(c.total_spent ?? 0)}
                    </Text>
                  ))}
              </View>
            ) : null}
          </>
        ) : reportType === "transactions" && txPage ? (
          <Text style={styles.txSummary}>
            {t("reports.transactions_preview_title")} · {txPage.count ?? txPage.results.length}{" "}
            {t("reports.in_date_range")}
          </Text>
        ) : (
          <View style={styles.previewPlaceholderInner}>
            <MaterialCommunityIcons name="chart-timeline-variant" size={36} color={colors.gray300} />
            <Text style={styles.placeholderText}>{t("reports.preview_summary_placeholder")}</Text>
          </View>
        )}

        <View style={styles.liveBlock}>
          <View style={[styles.liveHead, { flexDirection: rowDir }]}>
            <MaterialCommunityIcons name="table-eye" size={20} color={colors.primary} />
            <View style={styles.liveHeadText}>
              <Text style={styles.livePreviewTitle}>{t("reports.live_preview")}</Text>
              <Text style={styles.livePreviewSubtitle}>{t("reports.live_preview_hint")}</Text>
            </View>
          </View>
          <ReportLivePreviewTable
            columns={visiblePreviewColumns}
            rows={previewRows}
            emptyMessage={t("reports.preview_empty_columns")}
            hint={rangeDisplay}
            rowDir={rowDir}
          />
        </View>
      </View>
    </FadeInViewDelayed>
  );

  return (
    <ScrollView style={adminStyles.screen} contentContainerStyle={[adminStyles.scrollContent, styles.scrollMax]}>
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>{t("reports.page_title")}</Text>
        <Text style={styles.pageSubtitle}>
          <Text style={styles.pageSubtitleEm}>{t("reports.page_subtitle_lead")}</Text>
          <Text>{` — ${t("reports.page_subtitle")}`}</Text>
        </Text>
      </View>

      <View style={[isWide ? styles.twoCol : styles.oneCol, { flexDirection: rowDir }]}>
        <View style={isWide ? styles.colSetup : undefined}>{setupCard}</View>
        <View style={isWide ? styles.colPreview : undefined}>{previewContent}</View>
      </View>

      <Toast
        message={toast?.message ?? ""}
        variant={toast?.variant ?? "error"}
        visible={!!toast}
        onDismiss={() => setToast(null)}
      />
      <MessageDialog
        visible={!!exportErrorDialog}
        variant="error"
        title={exportErrorDialog?.title ?? ""}
        message={exportErrorDialog?.message ?? ""}
        onDismiss={() => setExportErrorDialog(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollMax: {
    ...(Platform.OS === "web" ? { maxWidth: 1200, width: "100%", alignSelf: "center" } : {}),
  },
  pageHeader: {
    marginBottom: spacing[5],
    paddingBottom: spacing[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pageTitle: {
    ...typography["3xl"],
    fontWeight: "800",
    color: colors.primaryDark,
    letterSpacing: -0.8,
  },
  pageSubtitle: {
    ...typography.base,
    color: colors.gray600,
    marginTop: spacing[2],
    maxWidth: 720,
    lineHeight: 24,
  },
  pageSubtitleEm: {
    fontWeight: "800",
    fontStyle: "italic",
    color: colors.primaryDark,
  },
  scrollHint: {
    ...typography.xs,
    color: colors.gray500,
    marginBottom: spacing[1],
    fontStyle: "italic",
  },
  typeScroll: {
    marginBottom: spacing[1],
  },
  twoCol: {
    gap: spacing[4],
    alignItems: "flex-start",
  },
  oneCol: {
    gap: spacing[4],
  },
  colSetup: {
    flex: 1,
    minWidth: 0,
    width: "100%",
    maxWidth: 560,
  },
  colPreview: {
    flex: 1,
    minWidth: 280,
    width: "100%",
  },
  setupCard: {
    backgroundColor: colors.white,
    borderRadius: radius["2xl"],
    padding: spacing[5],
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...shadows.sm,
    ...(Platform.OS === "web"
      ? ({
          boxShadow: "0 8px 30px rgba(15, 23, 42, 0.08), 0 1px 0 rgba(255,255,255,0.9) inset",
        } as object)
      : {}),
  },
  setupCardTitle: {
    ...typography.xs,
    fontWeight: "700",
    color: colors.gray500,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: spacing[3],
  },
  fieldLabel: {
    ...typography.xs,
    fontWeight: "700",
    color: colors.gray600,
    marginBottom: spacing[2],
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  fieldLabelSpaced: {
    marginTop: spacing[4],
  },
  fieldRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
    marginBottom: spacing[2],
  },
  rangePill: {
    ...typography.xs,
    fontWeight: "600",
    color: colors.primary,
    backgroundColor: "#eff6ff",
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    borderRadius: radius.full,
    overflow: "hidden",
  },
  chipScroll: {
    gap: spacing[2],
    paddingBottom: spacing[2],
    flexWrap: "nowrap",
  },
  typeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[4],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.gray50,
  },
  typeChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryDark,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 2px 8px rgba(30, 64, 175, 0.35)" } as object) : {}),
  },
  typeChipText: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.gray800,
    maxWidth: 140,
  },
  typeChipTextActive: {
    color: colors.white,
  },
  presetChip: {
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  presetChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  presetChipText: {
    ...typography.sm,
    fontWeight: "600",
    color: colors.gray700,
  },
  presetChipTextActive: {
    color: colors.white,
  },
  columnSection: {
    marginTop: spacing[4],
    gap: spacing[3],
  },
  columnSectionHead: {
    alignItems: "flex-start",
    gap: spacing[3],
  },
  columnSectionTitles: {
    flex: 1,
    minWidth: 0,
  },
  columnSectionTitle: {
    ...typography.sm,
    fontWeight: "800",
    color: colors.gray900,
    letterSpacing: -0.2,
  },
  columnSectionSubtitle: {
    ...typography.xs,
    color: colors.gray500,
    marginTop: 2,
    lineHeight: 18,
  },
  exportRow: {
    gap: spacing[2],
    flexWrap: "wrap",
  },
  exportOption: {
    flex: 1,
    minWidth: 88,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing[2],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[2],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  exportOptionActive: {
    borderColor: colors.primary,
    backgroundColor: "#eff6ff",
  },
  exportOptionDisabled: {
    opacity: 0.45,
  },
  exportOptionText: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.gray700,
  },
  exportOptionTextActive: {
    color: colors.primaryDark,
  },
  generateBtn: {
    marginTop: spacing[4],
    alignSelf: "stretch",
    maxWidth: 400,
  },
  secondaryBtn: {
    marginTop: spacing[2],
    alignSelf: "stretch",
    maxWidth: 400,
  },
  spinner: {
    marginTop: spacing[2],
  },
  previewCard: {
    backgroundColor: "#fafbfc",
    borderRadius: radius["2xl"],
    padding: spacing[5],
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...shadows.sm,
    ...(Platform.OS === "web"
      ? ({
          boxShadow: "0 12px 40px rgba(30, 58, 138, 0.07)",
        } as object)
      : {}),
  },
  liveBlock: {
    marginTop: spacing[5],
    paddingTop: spacing[4],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  liveHead: {
    alignItems: "center",
    gap: spacing[3],
    marginBottom: spacing[3],
  },
  liveHeadText: {
    flex: 1,
    minWidth: 0,
  },
  livePreviewTitle: {
    ...typography.sm,
    fontWeight: "800",
    color: colors.primaryDark,
    letterSpacing: 0.2,
  },
  livePreviewSubtitle: {
    ...typography.xs,
    color: colors.gray500,
    marginTop: 2,
    lineHeight: 18,
  },
  txSummary: {
    ...typography.sm,
    color: colors.gray700,
    marginBottom: spacing[2],
  },
  previewPlaceholderInner: {
    alignItems: "center",
    paddingVertical: spacing[4],
    marginBottom: spacing[2],
  },
  previewCardTitle: {
    ...typography.xs,
    fontWeight: "700",
    color: colors.gray500,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: spacing[3],
  },
  previewLoading: {
    marginVertical: spacing[6],
  },
  statRow: {
    gap: spacing[3],
    flexWrap: "wrap",
  },
  statTile: {
    flex: 1,
    minWidth: 120,
    backgroundColor: "#ffffff",
    borderRadius: radius.lg,
    padding: spacing[3],
    borderWidth: 1,
    borderColor: "#e2e8f0",
    gap: spacing[1],
    ...(Platform.OS === "web" ? ({ boxShadow: "0 2px 12px rgba(15, 23, 42, 0.05)" } as object) : {}),
  },
  statTileValue: {
    ...typography.xl,
    fontWeight: "800",
    color: colors.gray900,
    marginTop: spacing[1],
  },
  statTileLabel: {
    ...typography.xs,
    fontWeight: "600",
    fontStyle: "italic",
    color: colors.gray600,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  previewSection: {
    marginTop: spacing[4],
    paddingTop: spacing[3],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  previewSectionTitle: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.gray800,
    marginBottom: spacing[2],
  },
  listRow: {
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing[2],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.gray200,
  },
  listRowLabel: {
    ...typography.sm,
    color: colors.gray700,
    flex: 1,
  },
  listRowValue: {
    ...typography.sm,
    fontWeight: "700",
    color: colors.gray900,
  },
  listMuted: {
    ...typography.sm,
    color: colors.gray600,
    marginBottom: spacing[2],
    lineHeight: 20,
  },
  txRow: {
    marginBottom: spacing[2],
  },
  txLine: {
    ...typography.sm,
    color: colors.gray700,
    lineHeight: 20,
  },
  previewPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    padding: spacing[8],
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
  },
  placeholderText: {
    ...typography.sm,
    color: colors.gray500,
    textAlign: "center",
    marginTop: spacing[2],
    maxWidth: 280,
    lineHeight: 20,
  },
});
