/**
 * Admin Reports: report type, date range presets, column selection, generate & export (reservations, transactions, revenue, occupancy, customers).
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
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { startOfDay, endOfDay, subDays, startOfMonth, endOfMonth, startOfYear, endOfYear, format } from "date-fns";
import { useTranslation } from "react-i18next";

import { ColumnSelector, getColumnsForReportType } from "@/components/admin";
import type { ReportType } from "@/components/admin";
import { Button, Toast } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors } from "@/components/ui/theme";
import {
  getRevenueReport,
  getOccupancyReport,
  getCustomersReport,
  exportReport,
  downloadAdminExport,
  buildCustomersReportCsv,
  getAdminUserTypes,
} from "@/services/admin.service";
import { transactionsService } from "@/services/transactions.service";
import { adminStyles } from "@/styles/adminStyles";
import { formatCurrency } from "@/utils/currency";
import { getErrorMessage } from "@/utils/errorHandler";

const REPORT_COLUMNS_STORAGE_KEY = "report_columns_";

const REPORT_TYPES: ReportType[] = ["revenue", "occupancy", "customers", "reservations", "transactions"];
const DATE_PRESETS = ["Today", "Yesterday", "Last 7 Days", "This Month", "Last Month", "This Year", "Custom"] as const;
const EXPORT_FORMATS = ["pdf", "csv", "excel"] as const;

function getDateRangeFromPreset(preset: (typeof DATE_PRESETS)[number]): { start_date: string; end_date: string } {
  const now = new Date();
  let start: Date;
  let end: Date;
  switch (preset) {
    case "Today":
      start = startOfDay(now);
      end = endOfDay(now);
      break;
    case "Yesterday":
      start = startOfDay(subDays(now, 1));
      end = endOfDay(subDays(now, 1));
      break;
    case "Last 7 Days":
      start = startOfDay(subDays(now, 6));
      end = endOfDay(now);
      break;
    case "This Month":
      start = startOfMonth(now);
      end = endOfMonth(now);
      break;
    case "Last Month":
      start = startOfMonth(subDays(now, 1));
      end = endOfMonth(subDays(now, 1));
      break;
    case "This Year":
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

export default function AdminReportsScreen() {
  const { t } = useTranslation();
  const [reportType, setReportType] = useState<ReportType>("revenue");
  const [datePreset, setDatePreset] = useState<(typeof DATE_PRESETS)[number]>("This Month");
  const [exportFormat, setExportFormat] = useState<(typeof EXPORT_FORMATS)[number]>("csv");
  const [selectedColumnIdsByType, setSelectedColumnIdsByType] = useState<Record<string, string[]>>({});
  const [columnSelectorVisible, setColumnSelectorVisible] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<{ message: string; variant: "error" | "success" } | null>(null);
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);

  const dateRange = useMemo(() => getDateRangeFromPreset(datePreset), [datePreset]);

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
        if (reportType === "transactions" && exportFormat === "pdf") {
          setToast({ message: t("reports.transactions_no_pdf"), variant: "error" });
          setExporting(false);
          return;
        }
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
        setToast({ message: getErrorMessage(err), variant: "error" });
      } finally {
        setExporting(false);
      }
    },
    [reportType, exportFormat, dateRange, t]
  );

  const handleGenerateFromModal = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      handleApplyColumns(ids);
      setColumnSelectorVisible(false);
      runExport(ids);
    },
    [handleApplyColumns, runExport]
  );

  const handleGenerateReport = useCallback(() => {
    const ids = selectedColumnIdsByType[reportType] ?? defaultColumnIds;
    if (ids.length === 0) {
      setToast({ message: t("reports.select_at_least_one_column", { defaultValue: "Select at least one column." }), variant: "error" });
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
    queryKey: ["admin", "reports", "transactions-sample"],
    queryFn: () => transactionsService.getAll({ page_size: 15 }),
    enabled: reportType === "transactions",
  });

  const exportCustomersCsv = useCallback(async () => {
    if (!customers) return;
    setExporting(true);
    try {
      const csv = buildCustomersReportCsv(customers);
      await downloadAdminExport(csv, `customers_summary_${dateRange.start_date}.csv`, "text/csv");
      setToast({ message: t("reports.export_success"), variant: "success" });
    } catch (err: unknown) {
      setToast({ message: getErrorMessage(err), variant: "error" });
    } finally {
      setExporting(false);
    }
  }, [customers, dateRange.start_date, t]);

  const loading = revLoading || occLoading || custLoading || (reportType === "transactions" && txLoading);

  return (
    <ScrollView style={adminStyles.screen} contentContainerStyle={adminStyles.scrollContent}>
      <Text style={adminStyles.sectionTitle}>{t("admin.date_range")}</Text>
      <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
        {REPORT_TYPES.map((r) => {
          const active = reportType === r;
          return (
            <Pressable
              key={r}
              onPress={() => setReportType(r)}
              style={[adminStyles.filterChip, active ? adminStyles.filterChipActive : adminStyles.filterChipInactive]}
            >
              <Text
                style={[
                  adminStyles.filterChipText,
                  active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive,
                ]}
              >
                {r === "revenue"
                  ? t("reports.revenue")
                  : r === "occupancy"
                    ? t("reports.occupancy")
                    : r === "customers"
                      ? t("reports.customers")
                      : r === "transactions"
                        ? t("reports.transactions")
                        : t("reports.reservations")}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[adminStyles.sectionTitle, { marginTop: 16 }]}>{t("reports.date_range_label")}</Text>
      <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
        {DATE_PRESETS.slice(0, 6).map((d) => {
          const active = datePreset === d;
          return (
            <Pressable
              key={d}
              onPress={() => setDatePreset(d)}
              style={[adminStyles.filterChip, active ? adminStyles.filterChipActive : adminStyles.filterChipInactive]}
            >
              <Text
                style={[
                  adminStyles.filterChipText,
                  active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive,
                ]}
              >
                {d}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[adminStyles.sectionTitle, { marginTop: 16 }]}>{t("reports.column_selection")}</Text>
      <View style={adminStyles.card}>
        <View style={[styles.row, { flexDirection: rowDir }]}>
          <Button
            title={t("reports.select_columns")}
            variant="outline"
            size="sm"
            onPress={() => setColumnSelectorVisible(true)}
          />
          <Text style={adminStyles.statLabel}>
            {t("reports.columns_selected", { n: selectedIds.length, total: columns.length })}
          </Text>
        </View>
      </View>

      <ColumnSelector
        visible={columnSelectorVisible}
        onClose={() => setColumnSelectorVisible(false)}
        title={t("reports.select_columns")}
        columns={columns}
        selectedIds={selectedIds}
        onApply={handleApplyColumns}
        onGenerate={handleGenerateFromModal}
        showGenerateButton
      />

      <Text style={[adminStyles.sectionTitle, { marginTop: 16 }]}>{t("reports.export_format")}</Text>
      <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
        {EXPORT_FORMATS.map((fmt) => {
          const active = exportFormat === fmt;
          return (
            <Pressable
              key={fmt}
              onPress={() => setExportFormat(fmt)}
              style={[adminStyles.filterChip, active ? adminStyles.filterChipActive : adminStyles.filterChipInactive]}
            >
              <Text
                style={[
                  adminStyles.filterChipText,
                  active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive,
                ]}
              >
                {fmt.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Button
        title={t("reports.generate")}
        variant="primary"
        size="lg"
        onPress={handleGenerateReport}
        disabled={exporting || selectedIds.length === 0}
        style={{ marginTop: 24 }}
      />
      {reportType === "customers" && customers ? (
        <Button
          title={t("reports.export_customers_csv")}
          variant="outline"
          size="md"
          onPress={() => exportCustomersCsv()}
          disabled={exporting}
          style={{ marginTop: 12 }}
        />
      ) : null}
      {exporting && <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 12 }} />}

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginVertical: 24 }} />
      ) : reportType === "revenue" && revenue ? (
        <FadeInViewDelayed>
          <View style={adminStyles.card}>
            <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>
              {t("reports.overall_revenue")}: {formatCurrency(revenue.total_revenue ?? 0)}
            </Text>
            <Text style={adminStyles.statLabel}>
              {t("reports.reservation_count")}: {revenue.reservation_count ?? revenue.booking_count ?? 0}
            </Text>
          </View>
        </FadeInViewDelayed>
      ) : reportType === "occupancy" && occupancy ? (
        <FadeInViewDelayed>
          <View style={adminStyles.card}>
            <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>
              {t("reports.overall_occupancy")}: {occupancy.overall_occupancy_rate ?? 0}%
            </Text>
          </View>
        </FadeInViewDelayed>
      ) : reportType === "customers" && customers ? (
        <FadeInViewDelayed>
          <View style={adminStyles.card}>
            <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>
              {t("reports.new_customers")}: {customers.new_customers_count ?? 0}
            </Text>
            <Text style={adminStyles.statLabel}>
              {t("reports.returning_customers")}: {customers.returning_customers_count ?? 0}
            </Text>
            {userTypesPage?.results?.length ? (
              <View style={{ marginTop: 12 }}>
                <Text style={adminStyles.sectionTitle}>{t("reports.user_types_breakdown")}</Text>
                {userTypesPage.results.map((ut) => (
                  <Text key={ut.id} style={adminStyles.statLabel}>
                    {ut.type}: {ut.user_count ?? 0}
                  </Text>
                ))}
              </View>
            ) : null}
            {customers.top_customers?.length ? (
              <View style={{ marginTop: 12 }}>
                <Text style={adminStyles.sectionTitle}>{t("reports.top_customers")}</Text>
                {customers.top_customers.slice(0, 5).map((c: { user_id?: string; email?: string; total_spent?: string }) => (
                  <Text key={c.user_id} style={adminStyles.statLabel}>
                    {c.email} · {formatCurrency(c.total_spent ?? 0)}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        </FadeInViewDelayed>
      ) : reportType === "transactions" && txPage ? (
        <FadeInViewDelayed>
          <View style={adminStyles.card}>
            <Text style={adminStyles.sectionTitle}>{t("reports.transactions_preview_title")}</Text>
            {txPage.results.map((log) => (
              <View key={log.id} style={{ marginBottom: 8 }}>
                <Text style={adminStyles.statLabel}>
                  #{log.id} · {log.transaction_type} / {log.transaction_source} · {formatCurrency(log.amount)}
                </Text>
              </View>
            ))}
          </View>
        </FadeInViewDelayed>
      ) : null}

      <Toast
        message={toast?.message ?? ""}
        variant={toast?.variant ?? "error"}
        visible={!!toast}
        onDismiss={() => setToast(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" },
});
