/**
 * Admin reservations — Stayline-branded list: filters, search, export, cards, pagination, bulk actions.
 */
import React, { useState, useCallback, useMemo, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  I18nManager,
  StyleSheet,
  Alert,
  Platform,
  Pressable,
  Share,
  useWindowDimensions,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { SafeAreaView } from "react-native-safe-area-context";

import { AdvancedFilters } from "@/components/admin/reservations/AdvancedFilters";
import { AdvancedSearchModal } from "@/components/admin/reservations/AdvancedSearchModal";
import { ExportReservationsModal } from "@/components/admin/reservations/ExportReservationsModal";
import { ImportReservationsModal } from "@/components/admin/reservations/ImportReservationsModal";
import { NewReservationModal } from "@/components/admin/reservations/NewReservationModal";
import { EditReservationModal } from "@/components/admin/reservations/EditReservationModal";
import { ReservationCard } from "@/components/admin/reservations/ReservationCard";
import { ReservationCardSkeleton } from "@/components/admin/reservations/ReservationCardSkeleton";
import { ReservationsBulkBar } from "@/components/admin/reservations/ReservationsBulkBar";
import { ReservationsEmptyState } from "@/components/admin/reservations/ReservationsEmptyState";
import { ReservationsFiltersPanel } from "@/components/admin/reservations/ReservationsFiltersPanel";
import { ReservationsPagination } from "@/components/admin/reservations/ReservationsPagination";
import { ReservationsSearchBar } from "@/components/admin/reservations/ReservationsSearchBar";
import { Button, ConfirmDialog } from "@/components/ui";
import { colors, spacing, typography } from "@/components/ui/theme";
import {
  type AdminReservation,
  updateAdminReservationStatus,
  releaseAdminReservationHold,
  confirmAdminReservation,
  exportAdminReservations,
  downloadAdminExport,
} from "@/services/admin.service";
import { useReservationFilters } from "@/hooks/useReservationFilters";
import { useReservations } from "@/hooks/useReservations";
import { adminStyles } from "@/styles/adminStyles";
import { edgePaddingX } from "@/styles/responsive";
import {
  filtersToExportQuery,
  filtersToListParams,
  type ReservationListFilterState,
  type SourceFilterValue,
} from "@/types/adminReservations";
import { reservationsToCsv } from "@/utils/reservationExportCsv";
import { getErrorMessage } from "@/utils/errorHandler";

const SKELETON_KEYS = ["s1", "s2", "s3", "s4", "s5"] as const;

type ReservationListRow = AdminReservation | { __skeleton: (typeof SKELETON_KEYS)[number] };

function isSkeletonRow(item: ReservationListRow): item is { __skeleton: (typeof SKELETON_KEYS)[number] } {
  return "__skeleton" in item;
}

function gridColumnsForWidth(w: number): number {
  if (w < 560) return 1;
  if (w < 820) return 2;
  if (w < 1180) return 3;
  return 4;
}

export default function AdminReservationsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width: windowWidth } = useWindowDimensions();
  const padX = edgePaddingX(windowWidth);
  const stackHero = windowWidth < 520;
  const numColumns = gridColumnsForWidth(windowWidth);
  const useGrid = numColumns > 1;
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);

  const labelFor = useCallback((key: string, def: string) => t(key, { defaultValue: def }), [t]);

  const { filters, patchFilters: patchFiltersBase, clearAllFilters: clearFiltersBase, debouncedSetSearch } = useReservationFilters();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [advancedSearchOpen, setAdvancedSearchOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [newReservationOpen, setNewReservationOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [editTarget, setEditTarget] = useState<AdminReservation | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AdminReservation | null>(null);
  const [bulkCancelOpen, setBulkCancelOpen] = useState(false);

  const patchFilters = useCallback(
    (patch: Partial<ReservationListFilterState>) => {
      patchFiltersBase(patch);
      setPage(1);
    },
    [patchFiltersBase]
  );

  const onDebouncedSearch = useCallback(
    (q: string) => {
      debouncedSetSearch(q, () => setPage(1));
    },
    [debouncedSetSearch]
  );

  const listParams = useMemo(() => filtersToListParams(filters, page, pageSize), [filters, page, pageSize]);

  const { data, isLoading, isFetching, isRefetching, refetch, dataUpdatedAt, isError, error: listError } =
    useReservations(listParams);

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
        const qp = filtersToExportQuery(filters);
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
    [t, filters]
  );

  const clearAllFilters = useCallback(() => {
    clearFiltersBase();
    setPage(1);
  }, [clearFiltersBase]);

  const rows = data?.results ?? [];
  const total = data?.count ?? 0;

  const refLabel = (r: AdminReservation) =>
    r.reservation_reference ?? r.booking_reference ?? `RES-${String(r.id).padStart(8, "0")}`;

  const openDetail = (id: number) => router.push(`/(admin)/reservations/${id}`);

  const lastUpdatedText = useMemo(() => {
    if (!dataUpdatedAt) return "";
    try {
      return new Date(dataUpdatedAt).toLocaleTimeString();
    } catch {
      return "";
    }
  }, [dataUpdatedAt]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        patchFilters({ search: "" });
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [patchFilters]);

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllOnPage = () => {
    if (selectedIds.size === rows.length) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(new Set(rows.map((r) => r.id)));
  };

  const exportSelectedCsv = async () => {
    const picked = rows.filter((r) => selectedIds.has(r.id));
    const csv = reservationsToCsv(picked);
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const blob = new Blob([csv], { type: "text/csv" });
      await downloadAdminExport(blob, "reservations_selected.csv", "text/csv");
      return;
    }
    await Share.share({ message: csv.slice(0, 48000), title: "reservations_selected.csv" });
  };

  const bulkConfirm = async () => {
    const ids = [...selectedIds];
    setBulkBusy(true);
    try {
      for (const id of ids) {
        const row = rows.find((r) => r.id === id);
        if (row && !row.confirmed && !row.canceled) {
          await confirmAdminReservation(String(id));
        }
      }
      invalidate();
      setSelectedIds(new Set());
    } catch (e) {
      Alert.alert(t("errors.server_error"), getErrorMessage(e));
    } finally {
      setBulkBusy(false);
    }
  };

  const runBulkCancel = async () => {
    const ids = [...selectedIds];
    setBulkBusy(true);
    try {
      for (const id of ids) {
        const row = rows.find((r) => r.id === id);
        if (row && !row.canceled) {
          await updateAdminReservationStatus(String(id), "cancelled");
        }
      }
      invalidate();
      setSelectedIds(new Set());
    } catch (e) {
      Alert.alert(t("errors.server_error"), getErrorMessage(e));
    } finally {
      setBulkBusy(false);
    }
  };

  const printList = () => {
    if (Platform.OS === "web" && typeof window !== "undefined" && window.print) {
      window.print();
      return;
    }
    void Share.share({
      message: rows.map((r) => `${refLabel(r)} ${r.check_in_date ?? r.check_in}`).join("\n"),
      title: "Reservations",
    });
  };

  const listHeader = (
    <View style={styles.headerBlock}>
      <SafeAreaView edges={["top"]} style={{ backgroundColor: colors.gray50 }}>
        <View
          style={[
            styles.topBar,
            {
              flexDirection: stackHero ? "column" : rowDir,
              alignItems: stackHero ? "stretch" : "center",
              paddingHorizontal: padX,
            },
          ]}
        >
          <View style={[styles.titleCol, stackHero && styles.titleColStacked]}>
            <Text style={styles.screenTitle}>{t("admin.reservations", { defaultValue: "Reservations" })}</Text>
            {lastUpdatedText ? (
              <Text style={styles.meta}>
                {labelFor("reservations.last_updated", "Last updated")}: {lastUpdatedText}
              </Text>
            ) : null}
          </View>
          <View style={[styles.heroActions, { flexDirection: rowDir }, stackHero && styles.heroActionsStacked]}
          >
            <Pressable
              onPress={() => setNewReservationOpen(true)}
              style={styles.newResBtn}
              accessibilityRole="button"
              accessibilityLabel={labelFor("reservations.new_reservation_cta", "New reservation")}
            >
              <MaterialCommunityIcons name="plus-circle-outline" size={20} color={colors.white} />
              <Text style={styles.newResBtnText}>{labelFor("reservations.new_reservation_cta", "New reservation")}</Text>
            </Pressable>
            <Pressable onPress={() => refetch()} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={t("common.refresh")}>
              <MaterialCommunityIcons name="refresh" size={22} color={colors.primary} />
            </Pressable>
            <Pressable
              onPress={() => {
                setSelectionMode((m) => !m);
                setSelectedIds(new Set());
              }}
              style={styles.iconBtn}
              accessibilityRole="button"
            >
              <MaterialCommunityIcons name={selectionMode ? "close" : "checkbox-multiple-marked-outline"} size={22} color={colors.primary} />
            </Pressable>
          </View>
        </View>
      </SafeAreaView>

      {selectionMode ? (
        <View style={[styles.selectRow, { flexDirection: rowDir, paddingHorizontal: padX }]}>
          <Pressable onPress={selectAllOnPage}>
            <Text style={styles.link}>{labelFor("reservations.select_page", "Select all on page")}</Text>
          </Pressable>
        </View>
      ) : null}

      <ReservationsBulkBar
        count={selectedIds.size}
        onExportSelected={exportSelectedCsv}
        onConfirmSelected={bulkConfirm}
        onCancelSelected={() => setBulkCancelOpen(true)}
        onClearSelection={() => setSelectedIds(new Set())}
        busy={bulkBusy}
        labelFor={labelFor}
      />

      <ReservationsFiltersPanel
        filters={{ status: filters.status, source: filters.source }}
        onStatus={(v) => patchFilters({ status: v })}
        onSource={(v: SourceFilterValue) => patchFilters({ source: v })}
        labelFor={labelFor}
      />

      <ReservationsSearchBar
        value={filters.search}
        onDebouncedChange={onDebouncedSearch}
        onOpenAdvanced={() => setAdvancedSearchOpen(true)}
        placeholder={labelFor(
          "reservations.search_placeholder_long",
          "Search by ID, guest, email, phone, room, or OTA ref"
        )}
      />

      <AdvancedFilters
        filters={filters}
        onChange={(patch) => patchFilters(patch)}
        onClearDates={() => patchFilters({ checkInFrom: "", checkInTo: "", checkOutFrom: "", checkOutTo: "" })}
        labelFor={labelFor}
      />

      <View style={[styles.actionsRow, { flexDirection: rowDir, paddingHorizontal: padX }]}>
        <Button title={labelFor("reservations.export", "Export")} variant="outline" size="sm" onPress={() => setExportOpen(true)} />
        <Button title={labelFor("reservations.import", "Import")} variant="outline" size="sm" onPress={() => setImportOpen(true)} />
        <Pressable onPress={printList} style={styles.printBtn} accessibilityRole="button" accessibilityLabel={t("common.print", "Print")}>
          <MaterialCommunityIcons name="printer-outline" size={22} color={colors.gray800} />
        </Pressable>
        <Button title={labelFor("reservations.clear_all_filters", "Clear filters")} variant="outline" size="sm" onPress={clearAllFilters} />
      </View>

      {total > 0 ? (
        <Text style={[adminStyles.statLabel, { marginBottom: spacing[2] }]}>
          {t("admin.total_count")}: {total}
          {isFetching && !isLoading ? ` · ${labelFor("common.loading", "Updating…")}` : ""}
        </Text>
      ) : null}

      {isError ? (
        <View style={[adminStyles.card, { marginBottom: 12, borderColor: colors.warning, borderWidth: 1 }]}>
          <Text style={adminStyles.statLabel}>{getErrorMessage(listError)}</Text>
          <Button title={t("common.retry")} variant="outline" size="sm" onPress={() => refetch()} style={{ marginTop: 8 }} />
        </View>
      ) : null}
    </View>
  );

  const listFooter =
    data && (data.next || data.previous || total > pageSize) ? (
      <ReservationsPagination
        page={page}
        pageSize={pageSize}
        totalCount={total}
        hasNext={!!data.next}
        hasPrevious={!!data.previous}
        onPageChange={setPage}
        onPageSizeChange={(n) => {
          setPageSize(n);
          setPage(1);
        }}
        labelFor={labelFor}
      />
    ) : null;

  const showSkeleton = isLoading && !data;
  const listData = useMemo((): ReservationListRow[] => {
    if (showSkeleton) return SKELETON_KEYS.map((k) => ({ __skeleton: k }));
    return rows;
  }, [showSkeleton, rows]);
  const emptyNoFilters =
    !filters.search.trim() &&
    filters.status === "all" &&
    filters.source === "all" &&
    !filters.checkInFrom &&
    !filters.checkInTo &&
    !filters.checkOutFrom &&
    !filters.checkOutTo &&
    !filters.roomId &&
    !filters.paymentStatus;

  return (
    <View style={adminStyles.screen}>
      <FlatList<ReservationListRow>
        key={String(numColumns)}
        data={listData}
        numColumns={numColumns}
        keyExtractor={(item) => (isSkeletonRow(item) ? item.__skeleton : String(item.id))}
        columnWrapperStyle={useGrid ? styles.gridRow : undefined}
            contentContainerStyle={[adminStyles.scrollContent, { paddingHorizontal: padX }]}
        ListHeaderComponent={listHeader}
        ListFooterComponent={listFooter}
            refreshControl={
              <RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} colors={[colors.primary]} />
            }
            ListEmptyComponent={
          showSkeleton ? null : (
            <ReservationsEmptyState
              variant={emptyNoFilters ? "empty" : "no_results"}
              onClearFilters={clearAllFilters}
              onResetSearch={() => {
                clearAllFilters();
              }}
              labelFor={labelFor}
            />
          )
        }
        renderItem={({ item }) => {
          if (isSkeletonRow(item)) {
            return (
              <View style={useGrid ? styles.gridCell : undefined}>
                <ReservationCardSkeleton compact={useGrid} />
              </View>
            );
          }
          const r = item;
          return (
            <View style={useGrid ? styles.gridCell : undefined}>
              <ReservationCard
                variant={useGrid ? "grid" : "default"}
                item={r}
                refLabel={refLabel(r)}
                selected={selectedIds.has(r.id)}
                selectionMode={selectionMode}
                onToggleSelect={() => toggleSelect(r.id)}
                onView={() => openDetail(r.id)}
                onEdit={() => setEditTarget(r)}
                onConfirm={() => confirmMutation.mutate(String(r.id))}
                onReleaseHold={() => releaseMutation.mutate(String(r.id))}
                onCancel={() => setCancelTarget(r)}
                confirmPending={confirmMutation.isPending}
                releasePending={releaseMutation.isPending}
                labelFor={labelFor}
              />
            </View>
          );
        }}
      />

      <AdvancedSearchModal
        visible={advancedSearchOpen}
        initialQuery={filters.search}
        onClose={() => setAdvancedSearchOpen(false)}
        onApply={(q) => patchFilters({ search: q })}
        labelFor={labelFor}
      />
      <ExportReservationsModal
        visible={exportOpen}
        onClose={() => setExportOpen(false)}
        onExport={(fmt) => void onExport(fmt)}
        labelFor={labelFor}
      />
      <ImportReservationsModal
        visible={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={async () => {
          await queryClient.invalidateQueries({ queryKey: ["admin", "reservations"] });
          await refetch();
        }}
        labelFor={labelFor}
      />
      <NewReservationModal
        visible={newReservationOpen}
        onClose={() => setNewReservationOpen(false)}
        onCreated={() => {
          invalidate();
          Alert.alert(labelFor("common.success", "Success"), labelFor("reservations.new_success", "Reservation created"));
        }}
        labelFor={labelFor}
      />
      <EditReservationModal
        visible={editTarget != null}
        reservation={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={() => {
          invalidate();
          setEditTarget(null);
          Alert.alert(labelFor("common.success", "Success"), labelFor("reservations.edit_success", "Reservation updated"));
        }}
        labelFor={labelFor}
      />
      <ConfirmDialog
        visible={cancelTarget != null}
        title={t("reservations.cancel_confirm_title")}
        message={t("reservations.cancel_confirm_body")}
        confirmLabel={t("reservations.action_cancel")}
        cancelLabel={t("common.cancel")}
        variant="danger"
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) statusMutation.mutate({ id: String(cancelTarget.id), st: "cancelled" });
          setCancelTarget(null);
        }}
      />
      <ConfirmDialog
        visible={bulkCancelOpen}
        title={t("reservations.cancel_confirm_title")}
        message={t("reservations.cancel_confirm_body")}
        confirmLabel={t("reservations.action_cancel")}
        cancelLabel={t("common.cancel")}
        variant="danger"
        onCancel={() => setBulkCancelOpen(false)}
        onConfirm={() => {
          setBulkCancelOpen(false);
          void runBulkCancel();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  gridRow: {
    gap: spacing[3],
    marginBottom: spacing[3],
    alignItems: "stretch",
  },
  gridCell: {
    flex: 1,
    minWidth: 0,
    maxWidth: "100%",
  },
  headerBlock: { marginBottom: spacing[1] },
  topBar: {
    flexWrap: "wrap",
    paddingBottom: spacing[2],
    gap: spacing[2],
  },
  titleCol: { flex: 1, minWidth: 0 },
  titleColStacked: { width: "100%", flex: undefined },
  heroActions: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing[2],
    flexShrink: 0,
  },
  heroActionsStacked: {
    alignSelf: "stretch",
    justifyContent: "flex-start",
  },
  screenTitle: { ...typography["2xl"], fontWeight: "800", color: colors.primary, flexShrink: 1 },
  meta: { ...typography.xs, color: colors.gray600, marginTop: 2 },
  newResBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
    borderRadius: 999,
    backgroundColor: colors.primary,
    borderWidth: 1,
    borderColor: colors.primaryDark,
  },
  newResBtnText: { ...typography.sm, color: colors.white, fontWeight: "800" },
  iconBtn: { padding: spacing[2] },
  selectRow: { marginBottom: spacing[2] },
  link: { ...typography.sm, color: colors.primary, fontWeight: "700" },
  actionsRow: { flexWrap: "wrap", gap: spacing[2], alignItems: "center", marginBottom: spacing[2] },
  printBtn: {
    padding: spacing[2],
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
});
