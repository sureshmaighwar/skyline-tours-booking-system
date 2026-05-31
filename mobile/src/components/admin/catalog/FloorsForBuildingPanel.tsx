/**
 * Floors CRUD for a selected building (master-detail subsection).
 */
import React, { useEffect, useMemo, useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Input, ConfirmDialog } from "@/components/ui";
import { MessageDialog } from "@/components/ui/MessageDialog";
import { colors, spacing, radius, typography } from "@/components/ui/theme";
import {
  AdminPremiumFormModal,
  PremiumModalFieldShell,
  PremiumModalActions,
} from "@/components/admin/AdminPremiumFormModal";
import { CatalogTableToolbar } from "@/components/admin/catalog/CatalogTableToolbar";
import { CatalogDataTable, CatalogTableRow, CatalogTableCell } from "@/components/admin/catalog/CatalogDataTable";
import { CATALOG_SEARCH_DEBOUNCE_MS } from "@/components/admin/catalog/catalogUtils";
import {
  createAdminFloor,
  deleteAdminFloor,
  getAdminFloorsPaginated,
  updateAdminFloor,
  type AdminBuildingRecord,
  type AdminFloorRecord,
} from "@/services/admin.service";
import { getErrorMessage } from "@/utils/errorHandler";
import { invalidateRoomCatalog } from "@/utils/catalogInvalidation";

export interface FloorsForBuildingPanelProps {
  building: AdminBuildingRecord | null;
}

export function FloorsForBuildingPanel({ building }: FloorsForBuildingPanelProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [ordering, setOrdering] = useState("sort_order,floor_number");
  const [modal, setModal] = useState<"add" | "edit" | null>(null);
  const [editing, setEditing] = useState<AdminFloorRecord | null>(null);
  const [form, setForm] = useState({ floor_number: "1", label: "", sort_order: "0" });
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [errorDialog, setErrorDialog] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    const h = setTimeout(() => setDebouncedSearch(searchInput.trim()), CATALOG_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(h);
  }, [searchInput]);

  useEffect(() => {
    setSearchInput("");
    setDebouncedSearch("");
  }, [building?.id]);

  const buildingId = building?.id;

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["admin", "floors", buildingId, debouncedSearch, ordering],
    queryFn: () =>
      getAdminFloorsPaginated({
        page: 1,
        page_size: 100,
        building: buildingId,
        search: debouncedSearch || undefined,
        ordering,
      }),
    enabled: buildingId != null,
  });

  const rows = useMemo(() => data?.results ?? [], [data?.results]);
  const onErr = (e: unknown) => setErrorDialog({ title: t("common.error"), message: getErrorMessage(e) });

  const saveMut = useMutation({
    mutationFn: () => {
      if (buildingId == null) throw new Error("No building selected");
      const payload = {
        building: buildingId,
        floor_number: parseInt(form.floor_number, 10),
        label: form.label.trim() || `Floor ${form.floor_number}`,
        sort_order: parseInt(form.sort_order, 10) || 0,
        is_active: true,
      };
      return modal === "edit" && editing ? updateAdminFloor(editing.id, payload) : createAdminFloor(payload);
    },
    onSuccess: () => {
      setModal(null);
      setEditing(null);
      invalidateRoomCatalog(queryClient);
    },
    onError: onErr,
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteAdminFloor(id),
    onSuccess: () => {
      setDeleteId(null);
      invalidateRoomCatalog(queryClient);
    },
    onError: onErr,
  });

  const openAdd = () => {
    setForm({ floor_number: "1", label: "", sort_order: "0" });
    setEditing(null);
    setModal("add");
  };

  const openEdit = (row: AdminFloorRecord) => {
    setEditing(row);
    setForm({
      floor_number: String(row.floor_number),
      label: row.label,
      sort_order: String(row.sort_order ?? 0),
    });
    setModal("edit");
  };

  if (!building) {
    return (
      <View style={styles.placeholder}>
        <MaterialCommunityIcons name="stairs" size={28} color={colors.gray400} />
        <Text style={styles.placeholderText}>
          {t("admin.select_building_for_floors", { defaultValue: "Select a building above to manage its floors." })}
        </Text>
      </View>
    );
  }

  const columns = [
    { id: "num", label: t("admin.floor_number", { defaultValue: "Floor #" }), width: 72, align: "center" as const, sortKey: "floor_number" },
    { id: "label", label: t("admin.floor_label", { defaultValue: "Label" }), flex: 2, minWidth: 120, sortKey: "label" },
    { id: "actions", label: t("admin.room_type_col_actions", { defaultValue: "Actions" }), width: 88, align: "right" as const },
  ];

  return (
    <View style={styles.wrap}>
      <Text style={styles.sectionTitle}>
        {t("admin.floors_for_building", { defaultValue: "Floors for {{name}}", name: building.building_name })}
      </Text>

      <CatalogTableToolbar
        search={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder={t("common.search")}
        onRefresh={() => refetch()}
        isRefetching={isRefetching}
        refreshLabel={t("common.refresh", { defaultValue: "Refresh" })}
        ordering={ordering}
        onOrderingChange={setOrdering}
        sortColumns={[
          { key: "floor_number", label: t("admin.floor_number", { defaultValue: "Number" }) },
          { key: "label", label: t("admin.floor_label", { defaultValue: "Label" }) },
        ]}
        addLabel={t("admin.add_floor", { defaultValue: "Add floor" })}
        onAdd={openAdd}
      />

      <CatalogDataTable
        columns={columns}
        isLoading={isLoading}
        emptyMessage={rows.length === 0 && !isLoading ? t("common.no_results", { defaultValue: "No results" }) : undefined}
        scrollHint={t("admin.catalog_scroll_hint", { defaultValue: "Scroll horizontally to see all columns" })}
        ordering={ordering}
        onOrderingChange={setOrdering}
      >
        {rows.map((row) => (
          <CatalogTableRow key={row.id}>
            <CatalogTableCell width={72} align="center">
              {String(row.floor_number)}
            </CatalogTableCell>
            <CatalogTableCell flex={2} minWidth={120}>
              {row.label}
            </CatalogTableCell>
            <CatalogTableCell width={88} align="right">
              <View style={styles.actions}>
                <Pressable onPress={() => openEdit(row)} style={styles.iconBtn}>
                  <MaterialCommunityIcons name="pencil-outline" size={18} color={colors.primary} />
                </Pressable>
                <Pressable onPress={() => setDeleteId(row.id)} style={styles.iconBtn}>
                  <MaterialCommunityIcons name="delete-outline" size={18} color={colors.error} />
                </Pressable>
              </View>
            </CatalogTableCell>
          </CatalogTableRow>
        ))}
      </CatalogDataTable>

      <AdminPremiumFormModal
        visible={modal !== null}
        onClose={() => setModal(null)}
        accent="catalog"
        icon="stairs"
        title={modal === "add" ? t("admin.add_floor", { defaultValue: "Add floor" }) : t("common.edit")}
        subtitle={building.building_name}
        footer={
          <PremiumModalActions
            cancelLabel={t("common.cancel")}
            onCancel={() => setModal(null)}
            confirmLabel={t("common.save")}
            onConfirm={() => saveMut.mutate()}
            confirmLoading={saveMut.isPending}
          />
        }
      >
        <PremiumModalFieldShell>
          <Input
            label={t("admin.floor_number", { defaultValue: "Floor number" })}
            value={form.floor_number}
            onChangeText={(v) => setForm((f) => ({ ...f, floor_number: v }))}
            keyboardType="number-pad"
          />
        </PremiumModalFieldShell>
        <PremiumModalFieldShell>
          <Input label={t("admin.floor_label", { defaultValue: "Label" })} value={form.label} onChangeText={(v) => setForm((f) => ({ ...f, label: v }))} />
        </PremiumModalFieldShell>
      </AdminPremiumFormModal>

      <ConfirmDialog
        visible={deleteId != null}
        title={t("common.delete")}
        message={t("admin.floor_delete_confirm", { defaultValue: "Delete this floor?" })}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => deleteId != null && deleteMut.mutate(deleteId)}
        onCancel={() => setDeleteId(null)}
        variant="danger"
      />
      <MessageDialog visible={!!errorDialog} title={errorDialog?.title ?? ""} message={errorDialog?.message ?? ""} variant="error" onDismiss={() => setErrorDialog(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: spacing[4], paddingTop: spacing[4], borderTopWidth: 1, borderTopColor: colors.gray100 },
  sectionTitle: { ...typography.base, fontWeight: "800", color: colors.gray900, marginBottom: spacing[3] },
  placeholder: {
    marginTop: spacing[4],
    padding: spacing[6],
    alignItems: "center",
    gap: spacing[2],
    borderRadius: radius.lg,
    backgroundColor: colors.gray50,
    borderWidth: 1,
    borderColor: colors.gray100,
  },
  placeholderText: { ...typography.sm, color: colors.gray600, textAlign: "center" },
  actions: { flexDirection: "row", justifyContent: "flex-end" },
  iconBtn: { padding: 6 },
});
