/**
 * Buildings catalog with master-detail floors subsection.
 */
import React, { useEffect, useMemo, useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Input, ConfirmDialog } from "@/components/ui";
import { MessageDialog } from "@/components/ui/MessageDialog";
import { colors, spacing, typography } from "@/components/ui/theme";
import {
  AdminPremiumFormModal,
  PremiumModalFieldShell,
  PremiumModalActions,
} from "@/components/admin/AdminPremiumFormModal";
import { CatalogTableToolbar } from "@/components/admin/catalog/CatalogTableToolbar";
import { CatalogDataTable, CatalogTableRow, CatalogTableCell } from "@/components/admin/catalog/CatalogDataTable";
import { FloorsForBuildingPanel } from "@/components/admin/catalog/FloorsForBuildingPanel";
import { CATALOG_SEARCH_DEBOUNCE_MS } from "@/components/admin/catalog/catalogUtils";
import {
  createAdminBuilding,
  deleteAdminBuilding,
  getAdminBuildingsPaginated,
  updateAdminBuilding,
  type AdminBuildingRecord,
} from "@/services/admin.service";
import { getErrorMessage } from "@/utils/errorHandler";
import { invalidateRoomCatalog } from "@/utils/catalogInvalidation";

export function BuildingsCatalogPanel() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [ordering, setOrdering] = useState("building_name");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [modal, setModal] = useState<"add" | "edit" | null>(null);
  const [editing, setEditing] = useState<AdminBuildingRecord | null>(null);
  const [form, setForm] = useState({ building_name: "", building_number: "", area: "1", address: "" });
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [errorDialog, setErrorDialog] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    const h = setTimeout(() => setDebouncedSearch(searchInput.trim()), CATALOG_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(h);
  }, [searchInput]);

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["admin", "buildings", debouncedSearch, ordering],
    queryFn: () =>
      getAdminBuildingsPaginated({
        page: 1,
        page_size: 100,
        search: debouncedSearch || undefined,
        ordering,
      }),
  });

  const rows = useMemo(() => data?.results ?? [], [data?.results]);
  const selectedBuilding = useMemo(() => rows.find((r) => r.id === selectedId) ?? null, [rows, selectedId]);

  useEffect(() => {
    if (rows.length === 0) {
      setSelectedId(null);
      return;
    }
    if (selectedId == null || !rows.some((r) => r.id === selectedId)) {
      setSelectedId(rows[0]!.id);
    }
  }, [rows, selectedId]);

  const onErr = (e: unknown) => setErrorDialog({ title: t("common.error"), message: getErrorMessage(e) });

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        building_name: form.building_name.trim(),
        building_number: form.building_number.trim(),
        area: parseInt(form.area, 10) || 0,
        address: form.address.trim(),
      };
      return modal === "edit" && editing ? updateAdminBuilding(editing.id, payload) : createAdminBuilding(payload);
    },
    onSuccess: (result: AdminBuildingRecord) => {
      const wasAdd = modal === "add";
      setModal(null);
      setEditing(null);
      invalidateRoomCatalog(queryClient);
      if (wasAdd && result?.id != null) setSelectedId(result.id);
    },
    onError: onErr,
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteAdminBuilding(id),
    onSuccess: () => {
      setDeleteId(null);
      invalidateRoomCatalog(queryClient);
    },
    onError: onErr,
  });

  const openAdd = () => {
    setForm({ building_name: "", building_number: "", area: "1", address: "" });
    setEditing(null);
    setModal("add");
  };

  const openEdit = (row: AdminBuildingRecord) => {
    setEditing(row);
    setForm({
      building_name: row.building_name,
      building_number: row.building_number,
      area: String(row.area ?? 0),
      address: row.address ?? "",
    });
    setModal("edit");
  };

  const columns = [
    { id: "name", label: t("admin.building_name", { defaultValue: "Name" }), flex: 2, minWidth: 120, sortKey: "building_name" },
    { id: "number", label: t("admin.building_number", { defaultValue: "Number" }), width: 80, sortKey: "building_number" },
    { id: "address", label: t("admin.address", { defaultValue: "Address" }), flex: 2, minWidth: 100 },
    { id: "actions", label: t("admin.room_type_col_actions", { defaultValue: "Actions" }), width: 88, align: "right" as const },
  ];

  return (
    <View>
      <Text style={styles.hint}>
        {t("admin.buildings_modal_hint", {
          defaultValue: "Select a building row to add or edit floors below. Inventory import may create a default MAIN building.",
        })}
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
          { key: "building_name", label: t("admin.building_name", { defaultValue: "Name" }) },
          { key: "building_number", label: t("admin.building_number", { defaultValue: "Number" }) },
        ]}
        addLabel={t("admin.add_building", { defaultValue: "Add building" })}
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
          <CatalogTableRow key={row.id} selected={selectedId === row.id} onPress={() => setSelectedId(row.id)}>
            <CatalogTableCell flex={2} minWidth={120}>
              <Text style={[styles.nameText, selectedId === row.id && styles.nameTextSelected]} numberOfLines={1}>
                {row.building_name}
              </Text>
            </CatalogTableCell>
            <CatalogTableCell width={80}>
              {row.building_number}
            </CatalogTableCell>
            <CatalogTableCell flex={2} minWidth={100}>
              {row.address || "—"}
            </CatalogTableCell>
            <CatalogTableCell width={88} align="right">
              <View style={styles.actions}>
                <Pressable onPress={() => openEdit(row)} style={styles.iconBtn}>
                  <MaterialCommunityIcons name="pencil-outline" size={18} color={colors.primary} />
                </Pressable>
                <Pressable
                  onPress={() => setDeleteId(row.id)}
                  style={styles.iconBtn}
                >
                  <MaterialCommunityIcons name="delete-outline" size={18} color={colors.error} />
                </Pressable>
              </View>
            </CatalogTableCell>
          </CatalogTableRow>
        ))}
      </CatalogDataTable>

      <FloorsForBuildingPanel building={selectedBuilding} />

      <AdminPremiumFormModal
        visible={modal !== null}
        onClose={() => setModal(null)}
        accent="catalog"
        icon="office-building"
        title={modal === "add" ? t("admin.add_building", { defaultValue: "Add building" }) : t("common.edit")}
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
          <Input label={t("admin.building_name", { defaultValue: "Name" })} value={form.building_name} onChangeText={(v) => setForm((f) => ({ ...f, building_name: v }))} />
        </PremiumModalFieldShell>
        <PremiumModalFieldShell>
          <Input label={t("admin.building_number", { defaultValue: "Number" })} value={form.building_number} onChangeText={(v) => setForm((f) => ({ ...f, building_number: v }))} />
        </PremiumModalFieldShell>
        <PremiumModalFieldShell>
          <Input label={t("admin.address", { defaultValue: "Address" })} value={form.address} onChangeText={(v) => setForm((f) => ({ ...f, address: v }))} />
        </PremiumModalFieldShell>
      </AdminPremiumFormModal>

      <ConfirmDialog
        visible={deleteId != null}
        title={t("common.delete")}
        message={t("admin.building_delete_confirm", { defaultValue: "Delete this building?" })}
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
  hint: { ...typography.sm, color: colors.gray600, marginBottom: spacing[3] },
  nameText: { ...typography.sm, fontWeight: "600", color: colors.gray800 },
  nameTextSelected: { color: colors.primaryDark, fontWeight: "800" },
  actions: { flexDirection: "row", justifyContent: "flex-end" },
  iconBtn: { padding: 6 },
});
