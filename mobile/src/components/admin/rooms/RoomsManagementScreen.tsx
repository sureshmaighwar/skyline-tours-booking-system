/**
 * Admin room inventory — table-first CRUD hub with server filters, bulk actions, import/export.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  RefreshControl,
  ScrollView,
  I18nManager,
  StyleSheet,
  useWindowDimensions,
  ActivityIndicator,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { SearchBar, Button, ConfirmDialog, MessageDialog } from "@/components/ui";
import { colors, spacing, radius, typography, shadows } from "@/components/ui/theme";
import { RoomBulkActionBar } from "@/components/admin/rooms/RoomBulkActionBar";
import { RoomExportButton } from "@/components/admin/rooms/RoomExportButton";
import { RoomFormModal } from "@/components/admin/rooms/RoomFormModal";
import { RoomImportModal } from "@/components/admin/rooms/RoomImportModal";
import { RoomTypesCatalogModal } from "@/components/admin/catalog/RoomTypesCatalogModal";
import { BuildingsCatalogModal } from "@/components/admin/catalog/BuildingsCatalogModal";
import { AmenitiesCatalogModal } from "@/components/admin/catalog/AmenitiesCatalogModal";
import { RoomsDataTable, type AdminRoomRow } from "@/components/admin/rooms/RoomsDataTable";
import {
  RoomsFilterPanel,
  roomsFilterToParams,
  type RoomsFilterState,
} from "@/components/admin/rooms/RoomsFilterPanel";
import {
  buildRoomPayload,
  emptyRoomForm,
  fillFormFromRoom,
  formatRoomSaveError,
  statusSlugLabel,
} from "@/components/admin/rooms/roomFormUtils";
import { useAdminInventorySync } from "@/hooks/useAdminInventorySync";
import {
  bulkDeleteAdminRooms,
  bulkUpdateAdminRooms,
  createAdminRoom,
  deleteAdminRoom,
  getAdminRoomById,
  getAdminRoomFloorOptions,
  getAdminRooms,
  getAdminRoomTypes,
  getAmenities,
  updateAdminRoom,
} from "@/services/admin.service";
import { adminStyles } from "@/styles/adminStyles";
import { edgePaddingX } from "@/styles/responsive";
import { invalidateRoomCatalog } from "@/utils/catalogInvalidation";

const SEARCH_DEBOUNCE_MS = 180;
const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;

function firstQueryParam(p: string | string[] | undefined): string | undefined {
  if (p == null) return undefined;
  return Array.isArray(p) ? p[0] : p;
}

export default function RoomsManagementScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ prefill_room?: string; open_add?: string; openCatalog?: string }>();
  const queryClient = useQueryClient();
  const { width: windowWidth } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filtersExpanded, setFiltersExpanded] = useState(true);
  const [filters, setFilters] = useState<RoomsFilterState>({
    status: [],
    roomTypeIds: [],
    priceMin: "",
    priceMax: "",
  });
  const [ordering, setOrdering] = useState<string>("floor_number");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZE_OPTIONS)[number]>(20);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const [roomModal, setRoomModal] = useState<"add" | "view" | "edit" | null>(null);
  const [viewingRoomId, setViewingRoomId] = useState<string | null>(null);
  const [roomForm, setRoomForm] = useState(emptyRoomForm());
  const [roomTypeId, setRoomTypeId] = useState("");
  const [saveError, setSaveError] = useState<Record<string, string[]> | string | null>(null);
  const [deleteRoomId, setDeleteRoomId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [catalogModal, setCatalogModal] = useState<"types" | "buildings" | "amenities" | null>(null);

  useEffect(() => {
    const h = setTimeout(() => setDebouncedSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(h);
  }, [searchInput]);

  useEffect(() => {
    const oc = firstQueryParam(params.openCatalog);
    if (oc === "types") setCatalogModal("types");
    else if (oc === "buildings") setCatalogModal("buildings");
  }, [params.openCatalog]);

  const closeCatalogModal = useCallback(() => {
    setCatalogModal(null);
    invalidateRoomCatalog(queryClient);
    if (params.openCatalog) {
      router.setParams({ openCatalog: "" });
    }
  }, [queryClient, params.openCatalog, router]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, filters, ordering, pageSize]);

  const listParams = useMemo(
    () => ({
      page,
      page_size: pageSize,
      search: debouncedSearch || undefined,
      ...roomsFilterToParams(filters, ordering),
    }),
    [page, pageSize, debouncedSearch, filters, ordering]
  );

  const { data, isLoading, isRefetching, refetch, isFetching, dataUpdatedAt } = useQuery({
    queryKey: ["admin", "rooms", listParams],
    queryFn: () => getAdminRooms(listParams),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const [manualRefreshing, setManualRefreshing] = useState(false);
  const isRefreshing = isRefetching || isFetching || manualRefreshing;

  const invalidateRooms = useCallback(() => {
    invalidateRoomCatalog(queryClient);
  }, [queryClient]);

  const resetFiltersAfterImport = useCallback(() => {
    setFilters({
      status: [],
      roomTypeIds: [],
      priceMin: "",
      priceMax: "",
      isAvailable: undefined,
      floor: undefined,
    });
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  }, []);

  useAdminInventorySync(invalidateRooms);

  const { data: floorOptions = [] } = useQuery({
    queryKey: ["admin", "rooms", "floor-options"],
    queryFn: getAdminRoomFloorOptions,
    staleTime: 60_000,
  });

  const { data: roomTypesRaw, isLoading: roomTypesLoading } = useQuery({
    queryKey: ["admin-room-types"],
    queryFn: getAdminRoomTypes,
  });
  const roomTypes = useMemo(() => (Array.isArray(roomTypesRaw) ? roomTypesRaw : []), [roomTypesRaw]);

  const { data: amenitiesRaw, isLoading: amenitiesLoading } = useQuery({
    queryKey: ["admin-amenities-catalog"],
    queryFn: getAmenities,
  });
  const amenities = useMemo(() => (Array.isArray(amenitiesRaw) ? amenitiesRaw : []), [amenitiesRaw]);

  const rows = (data?.results ?? []) as AdminRoomRow[];
  const total = data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const handleRefresh = useCallback(async () => {
    setManualRefreshing(true);
    try {
      await refetch();
    } finally {
      setManualRefreshing(false);
    }
  }, [refetch]);

  const lastUpdatedLabel = useMemo(() => {
    if (!dataUpdatedAt) return null;
    return new Date(dataUpdatedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }, [dataUpdatedAt]);

  const createMut = useMutation({
    mutationFn: createAdminRoom,
    onSuccess: () => {
      setSaveError(null);
      setRoomModal(null);
      setRoomForm(emptyRoomForm());
      invalidateRooms();
    },
    onError: (e) => setSaveError(formatRoomSaveError(e)),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ReturnType<typeof buildRoomPayload> }) => updateAdminRoom(id, payload),
    onSuccess: () => {
      setSaveError(null);
      setRoomModal(null);
      setViewingRoomId(null);
      invalidateRooms();
    },
    onError: (e) => setSaveError(formatRoomSaveError(e)),
  });

  const deleteMut = useMutation({
    mutationFn: deleteAdminRoom,
    onSuccess: () => {
      setDeleteError(null);
      setDeleteRoomId(null);
      invalidateRooms();
    },
    onError: (e) => {
      const fe = formatRoomSaveError(e);
      const fallback = t("admin.rooms_delete_error_bookings", {
        defaultValue:
          "This room cannot be deleted because it has booking history. Cancel or reassign those reservations first, or unlist the room to hide it from guests.",
      });
      setDeleteError(typeof fe === "string" && fe.trim() ? fe : fallback);
    },
  });

  const bulkMut = useMutation({
    mutationFn: (args: { ids: number[]; action: string; extra?: { price?: string; room_type_id?: number } }) =>
      bulkUpdateAdminRooms(args.ids, args.action, args.extra),
    onSuccess: () => {
      setSelectedIds(new Set());
      invalidateRooms();
    },
  });

  const bulkDeleteMut = useMutation({
    mutationFn: (ids: number[]) => bulkDeleteAdminRooms(ids, false),
    onSuccess: () => {
      setSelectedIds(new Set());
      invalidateRooms();
    },
  });

  useEffect(() => {
    if (roomTypes.length > 0 && !roomTypes.some((rt) => String(rt.id) === roomTypeId)) {
      setRoomTypeId(String(roomTypes[0].id));
    }
  }, [roomTypes, roomTypeId]);

  useEffect(() => {
    const pr = firstQueryParam(params.prefill_room)?.trim();
    const openAdd = firstQueryParam(params.open_add) === "1" || firstQueryParam(params.open_add) === "true";
    if (openAdd && !roomTypesLoading) {
      setRoomForm(emptyRoomForm());
      if (roomTypes[0]) setRoomTypeId(String(roomTypes[0].id));
      if (pr) setRoomForm((f) => ({ ...f, room_number: pr }));
      setRoomModal("add");
      router.setParams({ prefill_room: "", open_add: "" });
    }
  }, [params.prefill_room, params.open_add, roomTypesLoading, roomTypes, router]);

  const openView = (row: AdminRoomRow) => {
    setViewingRoomId(String(row.id));
    setRoomForm(fillFormFromRoom(row as unknown as Record<string, unknown>));
    const rtId = typeof row.room_type === "object" && row.room_type ? (row.room_type as { id?: number }).id : undefined;
    setRoomTypeId(rtId != null ? String(rtId) : roomTypeId);
    setSaveError(null);
    setRoomModal("view");
  };

  const openEdit = async (row: AdminRoomRow) => {
    setViewingRoomId(String(row.id));
    setSaveError(null);
    setRoomModal("edit");
    try {
      const detail = await getAdminRoomById(String(row.id));
      setRoomForm(fillFormFromRoom(detail as Record<string, unknown>));
      const rtId = typeof detail.room_type === "object" ? detail.room_type?.id : detail.room_type;
      if (rtId != null) setRoomTypeId(String(rtId));
    } catch {
      setRoomForm(fillFormFromRoom(row as unknown as Record<string, unknown>));
    }
  };

  const selectRoomType = (id: string) => {
    setRoomTypeId(id);
    const rt = roomTypes.find((r) => String(r.id) === id) as { default_price_usd?: string | number | null } | undefined;
    if (rt?.default_price_usd != null) {
      setRoomForm((f) => ({
        ...f,
        price_per_night: f.price_per_night.trim() ? f.price_per_night : String(rt.default_price_usd),
      }));
    }
  };

  const openAdd = () => {
    setSaveError(null);
    setViewingRoomId(null);
    setRoomForm(emptyRoomForm());
    if (roomTypes[0]) selectRoomType(String(roomTypes[0].id));
    setRoomModal("add");
  };

  const openDuplicate = (row: AdminRoomRow) => {
    setSaveError(null);
    setViewingRoomId(null);
    const base = fillFormFromRoom(row as unknown as Record<string, unknown>);
    setRoomForm({ ...base, room_number: `${base.room_number}-copy` });
    const rtId = typeof row.room_type === "object" && row.room_type ? (row.room_type as { id?: number }).id : undefined;
    if (rtId != null) setRoomTypeId(String(rtId));
    setRoomModal("add");
  };

  const saveRoom = () => {
    const payload = buildRoomPayload(roomForm, roomTypeId, roomTypes);
    if (roomModal === "add") createMut.mutate(payload);
    else if (roomModal === "edit" && viewingRoomId) updateMut.mutate({ id: viewingRoomId, payload });
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allPageSelected = rows.length > 0 && rows.every((r) => selectedIds.has(r.id));
  const selectAllOnPage = () => {
    if (allPageSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(rows.map((r) => r.id)));
  };

  const tableLabels = {
    number: t("admin.rooms_col_number", { defaultValue: "Room #" }),
    name: t("admin.rooms_col_name", { defaultValue: "Name" }),
    type: t("rooms.filters.room_type", { defaultValue: "Type" }),
    floor: t("rooms.floor"),
    price: t("admin.rooms_col_price", { defaultValue: "Price / night" }),
    status: t("admin.room_status"),
    available: t("admin.rooms_col_available", { defaultValue: "Listed" }),
    actions: t("common.actions", { defaultValue: "Actions" }),
    yes: t("common.yes", { defaultValue: "Yes" }),
    no: t("common.no", { defaultValue: "No" }),
    view: t("common.view"),
    edit: t("common.edit"),
    duplicate: t("admin.rooms_duplicate", { defaultValue: "Duplicate" }),
    listRoom: t("admin.rooms_list", { defaultValue: "List room" }),
    unlistRoom: t("admin.rooms_unlist", { defaultValue: "Unlist room" }),
    delete: t("common.delete"),
    deleteBlocked: t("admin.rooms_delete_blocked", { defaultValue: "Has booking history — use Unlist instead" }),
    empty: t("rooms.no_rooms"),
    scrollHint: t("admin.rooms_scroll_hint", { defaultValue: "Scroll horizontally to see all columns" }),
  };

  return (
    <View style={[adminStyles.screen, styles.screenPad]}>
      <ScrollView
        contentContainerStyle={[adminStyles.scrollContent, styles.scroll, { paddingHorizontal: edgePaddingX(windowWidth) }]}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} colors={[colors.primary]} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View style={[styles.heroRow, { flexDirection: rowDir }]}>
            <View style={styles.heroText}>
              <Text style={styles.heroEyebrow}>{t("admin.rooms")}</Text>
              <Text style={styles.heroTitle}>{t("admin.rooms_hero_title")}</Text>
              {total ? (
                <Text style={styles.heroCount}>
                  {t("admin.total_count")}: {total}
                </Text>
              ) : null}
            </View>
            <View style={[styles.catalogBtns, { flexDirection: rowDir }]}>
              <Pressable onPress={() => setCatalogModal("types")} style={styles.catalogBtn}>
                <MaterialCommunityIcons name="shape-outline" size={16} color={colors.primaryDark} />
                <Text style={styles.catalogBtnText}>{t("admin.manage_room_types", { defaultValue: "Manage types" })}</Text>
              </Pressable>
              <Pressable onPress={() => setCatalogModal("buildings")} style={styles.catalogBtn}>
                <MaterialCommunityIcons name="office-building-outline" size={16} color={colors.primaryDark} />
                <Text style={styles.catalogBtnText}>
                  {t("admin.manage_buildings_floors", { defaultValue: "Buildings & floors" })}
                </Text>
              </Pressable>
              <Pressable onPress={() => setCatalogModal("amenities")} style={styles.catalogBtn}>
                <MaterialCommunityIcons name="sofa-outline" size={16} color={colors.primaryDark} />
                <Text style={styles.catalogBtnText}>{t("admin.manage_amenities", { defaultValue: "Manage amenities" })}</Text>
              </Pressable>
            </View>
            <View style={[styles.heroActions, { flexDirection: rowDir }]}>
              <RoomExportButton filters={listParams} label={t("admin.rooms_export", { defaultValue: "Export CSV" })} onError={setExportError} />
              <Pressable onPress={() => setImportOpen(true)} style={styles.secondaryBtn}>
                <MaterialCommunityIcons name="file-upload-outline" size={18} color={colors.primary} />
                <Text style={styles.secondaryBtnText}>{t("admin.rooms_import", { defaultValue: "Import" })}</Text>
              </Pressable>
              <Pressable onPress={openAdd} style={styles.primaryBtn}>
                <MaterialCommunityIcons name="plus" size={20} color={colors.white} />
                <Text style={styles.primaryBtnText}>{t("admin.add_room")}</Text>
              </Pressable>
            </View>
          </View>
          <SearchBar value={searchInput} onChangeText={setSearchInput} placeholder={t("common.search")} />
        </View>

        <RoomsFilterPanel
          expanded={filtersExpanded}
          onToggleExpanded={() => setFiltersExpanded((v) => !v)}
          filters={filters}
          onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
          roomTypes={roomTypes}
          floors={floorOptions}
          rowDir={rowDir}
          statusLabel={(s) => statusSlugLabel(t, s as "available")}
          labels={{
            filters: t("rooms.filters.title", { defaultValue: "Filters" }),
            status: t("admin.room_status"),
            roomType: t("rooms.filters.room_type", { defaultValue: "Room type" }),
            floor: t("admin.floor"),
            availability: t("admin.rooms_availability", { defaultValue: "Availability" }),
            priceRange: t("admin.rooms_price_range", { defaultValue: "Price (USD)" }),
            all: t("common.all", { defaultValue: "All" }),
            available: t("rooms.available", { defaultValue: "Available" }),
            unavailable: t("admin.rooms_unlisted", { defaultValue: "Unlisted" }),
            clear: t("rooms.filters.clear_all"),
          }}
        />

        <View style={[styles.tableToolbar, { flexDirection: rowDir }]}>
          <View style={[styles.pageSizeRow, { flexDirection: rowDir }]}>
            {PAGE_SIZE_OPTIONS.map((sz) => (
              <Pressable key={sz} onPress={() => setPageSize(sz)} style={[styles.pageSizeChip, pageSize === sz && styles.pageSizeChipOn]}>
                <Text style={[styles.pageSizeText, pageSize === sz && styles.pageSizeTextOn]}>{sz}</Text>
              </Pressable>
            ))}
          </View>
          <View style={[styles.toolbarMeta, { flexDirection: rowDir }]}>
            {lastUpdatedLabel ? (
              <Text style={styles.lastUpdated}>
                {t("admin.rooms_last_updated", { defaultValue: "Updated {{time}}", time: lastUpdatedLabel })}
              </Text>
            ) : null}
            <Pressable
              onPress={handleRefresh}
              disabled={isRefreshing}
              style={[styles.refreshBtn, { flexDirection: rowDir }]}
              accessibilityLabel={t("common.refresh", { defaultValue: "Refresh" })}
            >
              {isRefreshing ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <MaterialCommunityIcons name="refresh" size={20} color={colors.primary} />
              )}
              <Text style={styles.refreshBtnText}>{t("common.refresh", { defaultValue: "Refresh" })}</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.tableCard}>
          <RoomsDataTable
            rows={rows}
            loading={isLoading}
            ordering={ordering}
            onOrderingChange={setOrdering}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
            onSelectAllPage={selectAllOnPage}
            allPageSelected={allPageSelected}
            rowDir={rowDir}
            onView={openView}
            onEdit={openEdit}
            onDuplicate={openDuplicate}
            onToggleListed={(row) =>
              bulkMut.mutate({
                ids: [row.id],
                action: row.is_available !== false ? "deactivate" : "activate",
              })
            }
            onDelete={(row) => setDeleteRoomId(String(row.id))}
            labels={tableLabels}
            statusLabel={(s) => statusSlugLabel(t, s as "available")}
          />
        </View>

        {totalPages > 1 ? (
          <View style={[styles.pagination, { flexDirection: rowDir }]}>
            <Button title={t("common.previous")} variant="outline" size="sm" onPress={() => setPage((p) => Math.max(1, p - 1))} disabled={!data?.previous} />
            <Text style={styles.pageLabel}>
              {page} / {totalPages}
            </Text>
            <Button title={t("common.next")} variant="outline" size="sm" onPress={() => setPage((p) => p + 1)} disabled={!data?.next} />
          </View>
        ) : null}

        <View style={{ height: selectedIds.size > 0 ? 96 : spacing[4] }} />
      </ScrollView>

      <RoomBulkActionBar
        selectedCount={selectedIds.size}
        rowDir={rowDir}
        roomTypes={roomTypes}
        busy={bulkMut.isPending || bulkDeleteMut.isPending}
        onClear={() => setSelectedIds(new Set())}
        onSetStatus={(status) => {
          const action = status === "available" ? "set_available" : status === "maintenance" ? "set_maintenance" : "set_booked";
          bulkMut.mutate({ ids: Array.from(selectedIds), action });
        }}
        onSetPrice={(price) => bulkMut.mutate({ ids: Array.from(selectedIds), action: "set_price", extra: { price } })}
        onDeactivate={() => bulkMut.mutate({ ids: Array.from(selectedIds), action: "deactivate" })}
        onActivate={() => bulkMut.mutate({ ids: Array.from(selectedIds), action: "activate" })}
        onAssignType={(room_type_id) => bulkMut.mutate({ ids: Array.from(selectedIds), action: "assign_room_type", extra: { room_type_id } })}
        onDelete={() => bulkDeleteMut.mutate(Array.from(selectedIds))}
        labels={{
          selected: t("admin.rooms_selected", { defaultValue: "{count} selected" }),
          clear: t("common.clear", { defaultValue: "Clear" }),
          setAvailable: t("rooms.available", { defaultValue: "Available" }),
          setMaintenance: t("admin.status_maintenance"),
          deactivate: t("admin.rooms_deactivate", { defaultValue: "Deactivate" }),
          activate: t("admin.rooms_activate", { defaultValue: "Activate" }),
          setPrice: t("admin.rooms_set_price", { defaultValue: "Set price" }),
          assignType: t("admin.rooms_assign_type", { defaultValue: "Assign type" }),
          delete: t("common.delete"),
          pricePrompt: t("admin.rooms_bulk_price_prompt", { defaultValue: "Nightly price (USD)" }),
          typePrompt: t("admin.rooms_bulk_type_prompt", { defaultValue: "Choose room type" }),
          confirm: t("common.confirm", { defaultValue: "Apply" }),
          cancel: t("common.cancel"),
        }}
      />

      <RoomFormModal
        visible={roomModal !== null}
        mode={roomModal}
        form={roomForm}
        setForm={setRoomForm}
        roomTypeId={roomTypeId}
        setRoomTypeId={setRoomTypeId}
        onRoomTypeSelect={selectRoomType}
        roomTypes={roomTypes}
        roomTypesLoading={roomTypesLoading}
        amenities={amenities}
        amenitiesLoading={amenitiesLoading}
        saveError={saveError}
        saving={createMut.isPending || updateMut.isPending}
        contentMaxWidth={Math.min(720, Math.max(320, windowWidth - 32))}
        rowDir={rowDir}
        onClose={() => {
          setRoomModal(null);
          setViewingRoomId(null);
          setSaveError(null);
        }}
        onSave={saveRoom}
        onOpenRoomTypesCatalog={() => setCatalogModal("types")}
        onOpenBuildingsCatalog={() => setCatalogModal("buildings")}
        onOpenAmenitiesCatalog={() => setCatalogModal("amenities")}
      />

      <RoomTypesCatalogModal visible={catalogModal === "types"} onClose={closeCatalogModal} />
      <BuildingsCatalogModal visible={catalogModal === "buildings"} onClose={closeCatalogModal} />
      <AmenitiesCatalogModal visible={catalogModal === "amenities"} onClose={closeCatalogModal} />

      <RoomImportModal
        visible={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={async () => {
          resetFiltersAfterImport();
          invalidateRooms();
          await refetch();
        }}
        onExportError={setExportError}
        labelFor={(k, d) => t(k, { defaultValue: d })}
      />

      <ConfirmDialog
        visible={!!deleteRoomId}
        title={t("common.delete")}
        message={t("admin.rooms_delete_confirm")}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => deleteRoomId && deleteMut.mutate(deleteRoomId)}
        onCancel={() => {
          setDeleteRoomId(null);
          setDeleteError(null);
        }}
        variant="danger"
      />

      <MessageDialog visible={!!deleteError} title={t("common.error")} message={deleteError ?? ""} variant="error" onDismiss={() => setDeleteError(null)} />
      <MessageDialog visible={!!exportError} title={t("common.error")} message={exportError ?? ""} variant="error" onDismiss={() => setExportError(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screenPad: { paddingBottom: 0 },
  scroll: { paddingBottom: spacing[6] },
  hero: {
    padding: spacing[4],
    borderRadius: radius.xl,
    backgroundColor: "#faf5ff",
    borderWidth: 1,
    borderColor: "rgba(91, 33, 182, 0.1)",
    marginBottom: spacing[3],
    gap: spacing[3],
    ...shadows.sm,
  },
  heroRow: { alignItems: "flex-start", justifyContent: "space-between", gap: spacing[3], flexWrap: "wrap" },
  heroText: { flex: 1, minWidth: 200 },
  heroEyebrow: { ...typography.xs, fontWeight: "700", color: colors.primary, letterSpacing: 1.2, textTransform: "uppercase" },
  heroTitle: { ...typography.xl, fontWeight: "800", color: colors.gray900, marginTop: 4 },
  heroCount: { ...typography.sm, color: colors.gray600, marginTop: 4 },
  catalogBtns: { flexWrap: "wrap", gap: spacing[2], marginTop: spacing[2], flex: 1, minWidth: 200 },
  catalogBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: "#eff6ff",
  },
  catalogBtnText: { ...typography.xs, fontWeight: "700", color: colors.primaryDark },
  heroActions: { flexWrap: "wrap", gap: spacing[2], alignItems: "center" },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  primaryBtnText: { ...typography.sm, fontWeight: "800", color: colors.white },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.gray200,
    backgroundColor: colors.white,
  },
  secondaryBtnText: { ...typography.sm, fontWeight: "700", color: colors.primaryDark },
  tableToolbar: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[3],
    marginBottom: spacing[3],
    flexWrap: "wrap",
  },
  pageSizeRow: { alignItems: "center", gap: spacing[2], flexWrap: "wrap" },
  toolbarMeta: { alignItems: "center", gap: spacing[3], flexWrap: "wrap" },
  lastUpdated: { ...typography.xs, color: colors.gray500 },
  tableCard: { width: "100%", alignSelf: "stretch" },
  pageSizeChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.gray200,
  },
  pageSizeChipOn: { borderColor: colors.primary, backgroundColor: "#eff6ff" },
  pageSizeText: { ...typography.sm, color: colors.gray700, fontWeight: "600" },
  pageSizeTextOn: { color: colors.primaryDark },
  refreshBtn: { alignItems: "center", gap: 6, paddingVertical: 8, paddingHorizontal: 12 },
  refreshBtnText: { ...typography.sm, color: colors.primary, fontWeight: "700" },
  pagination: { alignItems: "center", justifyContent: "center", gap: spacing[3], marginTop: spacing[4] },
  pageLabel: { ...typography.sm, color: colors.gray600, fontWeight: "700" },
});
