/**
 * Admin Reports: report type, date range presets, column selection (ColumnSelector modal), generate & export.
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
  Platform,
} from "react-native";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getRevenueReport, getOccupancyReport, getCustomersReport, exportReport } from "@/services/admin.service";
import { colors } from "@/components/ui/theme";
import { adminStyles } from "@/styles/adminStyles";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { Button, Toast } from "@/components/ui";
import { ColumnSelector, getColumnsForReportType } from "@/components/admin";
import type { ReportType } from "@/components/admin";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { startOfDay, endOfDay, subDays, startOfMonth, endOfMonth, startOfYear, endOfYear, format } from "date-fns";

const REPORT_COLUMNS_STORAGE_KEY = "report_columns_";

const REPORT_TYPES: ReportType[] = ["revenue", "occupancy", "customers", "bookings"];
const DATE_PRESETS = ["Today", "Yesterday", "Last 7 Days", "This Month", "Last Month", "This Year", "Custom"] as const;
const EXPORT_FORMATS = ["pdf", "csv", "excel"] as const;

function getDateRangeFromPreset(preset: typeof DATE_PRESETS[number]): { start_date: string; end_date: string } {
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
  const [datePreset, setDatePreset] = useState<typeof DATE_PRESETS[number]>("This Month");
  const [exportFormat, setExportFormat] = useState<typeof EXPORT_FORMATS[number]>("csv");
  const [selectedColumnIdsByType, setSelectedColumnIdsByType] = useState<Record<string, string[]>>({});
  const [columnSelectorVisible, setColumnSelectorVisible] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<{ message: string; variant: "error" | "success" } | null>(null);
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : "row";

  const columns = useMemo(() => getColumnsForReportType(reportType), [reportType]);
  const defaultColumnIds = useMemo(() => columns.map((c) => c.id), [columns]);
  const selectedIds = useMemo(
    () => selectedColumnIdsByType[reportType] ?? defaultColumnIds,
    [reportType, selectedColumnIdsByType, defaultColumnIds],
  );

  // Load persisted column selection from AsyncStorage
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
        // ignore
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
    [reportType],
  );

  const handleGenerateFromModal = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      handleApplyColumns(ids);
      setColumnSelectorVisible(false);
      runExport(ids);
    },
    [handleApplyColumns, runExport],
  );

  const runExport = useCallback(
    async (columnIds: string[]) => {
      setExporting(true);
      const { start_date, end_date } = getDateRangeFromPreset(datePreset);
      try {
        const blob = await exportReport({
          format: exportFormat,
          report_type: reportType,
          start_date,
          end_date,
          columns: columnIds.length ? columnIds : undefined,
        });
        setToast({ message: t("reports.export_success") ?? "Report exported successfully.", variant: "success" });
        if (blob && typeof blob !== "string" && Platform.OS === "web") {
          const url = URL.createObjectURL(blob as Blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `report_${reportType}_${start_date}_${end_date}.${exportFormat === "excel" ? "xlsx" : exportFormat}`;
          a.click();
          URL.revokeObjectURL(url);
        }
      } catch (err: unknown) {
        const message = err && typeof err === "object" && "message" in err ? String((err as { message: string }).message) : "Export failed.";
        setToast({ message, variant: "error" });
      } finally {
        setExporting(false);
      }
    },
    [reportType, exportFormat, datePreset, t],
  );

  const handleGenerateReport = useCallback(() => {
    const ids = selectedColumnIdsByType[reportType] ?? defaultColumnIds;
    if (ids.length === 0) {
      setToast({ message: "Select at least one column.", variant: "error" });
      return;
    }
    runExport(ids);
  }, [reportType, selectedColumnIdsByType, defaultColumnIds, runExport]);

  const { data: revenue, isLoading: revLoading } = useQuery({
    queryKey: ["admin", "reports", "revenue"],
    queryFn: () => getRevenueReport(),
    enabled: reportType === "revenue",
  });
  const { data: occupancy, isLoading: occLoading } = useQuery({
    queryKey: ["admin", "reports", "occupancy"],
    queryFn: () => getOccupancyReport(),
    enabled: reportType === "occupancy",
  });
  const { data: customers, isLoading: custLoading } = useQuery({
    queryKey: ["admin", "reports", "customers"],
    queryFn: () => getCustomersReport(),
    enabled: reportType === "customers",
  });

  const loading = revLoading || occLoading || custLoading;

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
              <Text style={[adminStyles.filterChipText, active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive]}>
                {r === "revenue" ? t("reports.revenue") : r === "occupancy" ? t("reports.occupancy") : r === "customers" ? t("reports.customers") : t("reports.bookings")}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[adminStyles.sectionTitle, { marginTop: 16 }]}>Date range</Text>
      <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
        {DATE_PRESETS.slice(0, 6).map((d) => {
          const active = datePreset === d;
          return (
            <Pressable
              key={d}
              onPress={() => setDatePreset(d)}
              style={[adminStyles.filterChip, active ? adminStyles.filterChipActive : adminStyles.filterChipInactive]}
            >
              <Text style={[adminStyles.filterChipText, active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive]}>{d}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[adminStyles.sectionTitle, { marginTop: 16 }]}>Column selection</Text>
      <View style={adminStyles.card}>
        <View style={[styles.row, { flexDirection: rowDir }]}>
          <Button
            title={t("reports.select_columns") ?? "Select Columns"}
            variant="outline"
            size="sm"
            onPress={() => setColumnSelectorVisible(true)}
          />
          <Text style={adminStyles.statLabel}>
            {selectedIds.length} of {columns.length} columns selected
          </Text>
        </View>
      </View>

      <ColumnSelector
        visible={columnSelectorVisible}
        onClose={() => setColumnSelectorVisible(false)}
        title={t("reports.select_columns") ?? "Select Columns"}
        columns={columns}
        selectedIds={selectedIds}
        onApply={handleApplyColumns}
        onGenerate={handleGenerateFromModal}
        showGenerateButton
      />

      <Text style={[adminStyles.sectionTitle, { marginTop: 16 }]}>Export format</Text>
      <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
        {EXPORT_FORMATS.map((fmt) => {
          const active = exportFormat === fmt;
          return (
            <Pressable
              key={fmt}
              onPress={() => setExportFormat(fmt)}
              style={[adminStyles.filterChip, active ? adminStyles.filterChipActive : adminStyles.filterChipInactive]}
            >
              <Text style={[adminStyles.filterChipText, active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive]}>{fmt.toUpperCase()}</Text>
            </Pressable>
          );
        })}
      </View>

      <Button
        title={t("reports.generate") ?? "Generate report"}
        variant="primary"
        size="lg"
        onPress={handleGenerateReport}
        disabled={exporting || selectedIds.length === 0}
        style={{ marginTop: 24 }}
      />
      {exporting && <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 12 }} />}

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginVertical: 24 }} />
      ) : reportType === "revenue" && revenue ? (
        <FadeInViewDelayed>
          <View style={adminStyles.card}>
            <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>Total revenue: ${revenue.total_revenue ?? 0}</Text>
            <Text style={adminStyles.statLabel}>Bookings: {revenue.booking_count ?? 0}</Text>
          </View>
        </FadeInViewDelayed>
      ) : reportType === "occupancy" && occupancy ? (
        <FadeInViewDelayed>
          <View style={adminStyles.card}>
            <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>Overall occupancy: {occupancy.overall_occupancy_rate ?? 0}%</Text>
          </View>
        </FadeInViewDelayed>
      ) : reportType === "customers" && customers ? (
        <FadeInViewDelayed>
          <View style={adminStyles.card}>
            <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>New: {customers.new_customers_count ?? 0}</Text>
            <Text style={adminStyles.statLabel}>Returning: {customers.returning_customers_count ?? 0}</Text>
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
