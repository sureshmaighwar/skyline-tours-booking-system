/**
 * Room types catalog — table CRUD inside catalog hub modal.
 */
import React, { useEffect, useMemo, useState } from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Input, ConfirmDialog } from "@/components/ui";
import { MessageDialog } from "@/components/ui/MessageDialog";
import { colors, spacing } from "@/components/ui/theme";
import {
  AdminPremiumFormModal,
  PremiumModalFieldShell,
  PremiumModalActions,
} from "@/components/admin/AdminPremiumFormModal";
import { CatalogTableToolbar } from "@/components/admin/catalog/CatalogTableToolbar";
import { CatalogDataTable, CatalogTableRow, CatalogTableCell } from "@/components/admin/catalog/CatalogDataTable";
import { CATALOG_SEARCH_DEBOUNCE_MS, formatOptionalPrice, formatRoomTypeCount } from "@/components/admin/catalog/catalogUtils";
import {
  applyAdminRoomTypePrice,
  createAdminRoomType,
  deleteAdminRoomType,
  getAdminRoomTypesPaginated,
  updateAdminRoomType,
  type AdminRoomTypeRecord,
} from "@/services/admin.service";
import { getErrorMessage } from "@/utils/errorHandler";
import { invalidateRoomCatalog } from "@/utils/catalogInvalidation";

const ALLOWED_HINT = "Single, Double, Twin, Suite, Apartment, Deluxe, Premium";

export function RoomTypesCatalogPanel() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [ordering, setOrdering] = useState("sort_order,type");
  const [modal, setModal] = useState<"add" | "edit" | null>(null);
  const [editing, setEditing] = useState<AdminRoomTypeRecord | null>(null);
  const [form, setForm] = useState({
    type: "",
    default_price_usd: "",
    description: "",
    default_capacity: "",
    default_floor_number: "",
    sort_order: "0",
  });
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [errorDialog, setErrorDialog] = useState<{ title: string; message: string } | null>(null);
  const [successDialog, setSuccessDialog] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    const h = setTimeout(() => setDebouncedSearch(searchInput.trim()), CATALOG_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(h);
  }, [searchInput]);

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["admin", "room-types", debouncedSearch, ordering],
    queryFn: () =>
      getAdminRoomTypesPaginated({
        page: 1,
        page_size: 100,
        search: debouncedSearch || undefined,
        ordering,
      }),
  });

  const rows = useMemo(() => data?.results ?? [], [data?.results]);
  const deleteRow = useMemo(() => rows.find((r) => r.id === deleteId) ?? null, [rows, deleteId]);

  const onErr = (e: unknown) => setErrorDialog({ title: t("common.error"), message: getErrorMessage(e) });

  const buildPayload = () => ({
    type: form.type.trim(),
    default_price_usd: form.default_price_usd.trim() || null,
    description: form.description.trim(),
    default_capacity: form.default_capacity ? parseInt(form.default_capacity, 10) : null,
    default_floor_number: form.default_floor_number ? parseInt(form.default_floor_number, 10) : null,
    sort_order: parseInt(form.sort_order, 10) || 0,
  });

  const saveMut = useMutation({
    mutationFn: () =>
      modal === "edit" && editing ? updateAdminRoomType(editing.id, buildPayload()) : createAdminRoomType(buildPayload()),
    onSuccess: () => {
      setModal(null);
      setEditing(null);
      invalidateRoomCatalog(queryClient);
    },
    onError: onErr,
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteAdminRoomType(id),
    onSuccess: () => {
      setDeleteId(null);
      invalidateRoomCatalog(queryClient);
    },
    onError: onErr,
  });

  const applyPriceMut = useMutation({
    mutationFn: (id: number) => applyAdminRoomTypePrice(id),
    onSuccess: (data) => {
      invalidateRoomCatalog(queryClient);
      setSuccessDialog({
        title: t("common.success", { defaultValue: "Success" }),
        message: t("admin.apply_price_success", {
          defaultValue: "Updated nightly price on {{count}} room(s).",
          count: data?.updated_count ?? 0,
        }),
      });
    },
    onError: onErr,
  });

  const openAdd = () => {
    setForm({ type: "", default_price_usd: "", description: "", default_capacity: "", default_floor_number: "", sort_order: "0" });
    setEditing(null);
    setModal("add");
  };

  const openEdit = (row: AdminRoomTypeRecord) => {
    setEditing(row);
    setForm({
      type: row.type,
      default_price_usd: row.default_price_usd != null ? String(row.default_price_usd) : "",
      description: row.description ?? "",
      default_capacity: row.default_capacity != null ? String(row.default_capacity) : "",
      default_floor_number: row.default_floor_number != null ? String(row.default_floor_number) : "",
      sort_order: String(row.sort_order ?? 0),
    });
    setModal("edit");
  };

  const columns = useMemo(
    () => [
      { id: "type", label: t("admin.room_type_col_type", { defaultValue: "Type" }), flex: 2, minWidth: 100, sortKey: "type" },
      {
        id: "price",
        label: t("admin.room_type_col_price", { defaultValue: "Default price" }),
        flex: 1.2,
        minWidth: 88,
        sortKey: "default_price_usd",
      },
      {
        id: "rooms",
        label: t("admin.room_type_col_rooms", { defaultValue: "Rooms" }),
        width: 64,
        align: "center" as const,
        sortKey: "room_count",
      },
      {
        id: "floor",
        label: t("admin.room_type_col_floor", { defaultValue: "Default floor" }),
        width: 72,
        align: "center" as const,
        sortKey: "default_floor_number",
      },
      { id: "actions", label: t("admin.room_type_col_actions", { defaultValue: "Actions" }), width: 112, align: "right" as const },
    ],
    [t]
  );

  return (
    <View>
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
          { key: "type", label: t("admin.room_type", { defaultValue: "Type" }) },
          { key: "default_price_usd", label: t("admin.default_price", { defaultValue: "Price" }) },
          { key: "sort_order", label: t("admin.sort_order", { defaultValue: "Order" }) },
        ]}
        addLabel={t("admin.add_room_type", { defaultValue: "Add type" })}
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
            <CatalogTableCell flex={2} minWidth={100}>
              {row.type}
            </CatalogTableCell>
            <CatalogTableCell flex={1.2} minWidth={88}>
              {formatOptionalPrice(row.default_price_usd)}
            </CatalogTableCell>
            <CatalogTableCell width={64} align="center">
              {formatRoomTypeCount(row.listed_room_count, row.room_count)}
            </CatalogTableCell>
            <CatalogTableCell width={72} align="center">
              {row.default_floor_number != null ? String(row.default_floor_number) : "—"}
            </CatalogTableCell>
            <CatalogTableCell width={112} align="right">
              <View style={styles.actions}>
                <Pressable onPress={() => openEdit(row)} style={styles.iconBtn} accessibilityLabel={t("common.edit")}>
                  <MaterialCommunityIcons name="pencil-outline" size={18} color={colors.primary} />
                </Pressable>
                <Pressable
                  onPress={() => row.default_price_usd != null && applyPriceMut.mutate(row.id)}
                  style={[styles.iconBtn, row.default_price_usd == null && styles.iconBtnDisabled]}
                  disabled={row.default_price_usd == null || applyPriceMut.isPending}
                  accessibilityLabel={t("admin.apply_price_to_rooms", { defaultValue: "Apply price to rooms" })}
                >
                  <MaterialCommunityIcons
                    name="currency-usd"
                    size={18}
                    color={row.default_price_usd != null ? colors.primary : colors.gray400}
                  />
                </Pressable>
                <Pressable
                  onPress={() => setDeleteId(row.id)}
                  style={[styles.iconBtn, (row.room_count ?? 0) > 0 && styles.iconBtnDisabled]}
                  disabled={(row.room_count ?? 0) > 0}
                  accessibilityLabel={t("common.delete")}
                >
                  <MaterialCommunityIcons
                    name="delete-outline"
                    size={18}
                    color={(row.room_count ?? 0) > 0 ? colors.gray400 : colors.error}
                  />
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
        icon="shape"
        title={modal === "add" ? t("admin.add_room_type", { defaultValue: "Add type" }) : t("common.edit")}
        subtitle={ALLOWED_HINT}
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
          <Input label={t("admin.room_type", { defaultValue: "Type" })} value={form.type} onChangeText={(v) => setForm((f) => ({ ...f, type: v }))} />
        </PremiumModalFieldShell>
        <PremiumModalFieldShell>
          <Input
            label={t("admin.default_price", { defaultValue: "Default price (USD/night)" })}
            value={form.default_price_usd}
            onChangeText={(v) => setForm((f) => ({ ...f, default_price_usd: v }))}
            keyboardType="decimal-pad"
          />
        </PremiumModalFieldShell>
        <PremiumModalFieldShell>
          <Input label={t("common.description")} value={form.description} onChangeText={(v) => setForm((f) => ({ ...f, description: v }))} />
        </PremiumModalFieldShell>
        <PremiumModalFieldShell>
          <Input
            label={t("admin.default_floor", { defaultValue: "Default floor" })}
            value={form.default_floor_number}
            onChangeText={(v) => setForm((f) => ({ ...f, default_floor_number: v }))}
            keyboardType="number-pad"
          />
        </PremiumModalFieldShell>
      </AdminPremiumFormModal>

      <ConfirmDialog
        visible={deleteId != null}
        title={t("common.delete")}
        message={
          deleteRow
            ? t("admin.room_type_delete_confirm_named", {
                defaultValue: 'Delete room type "{{type}}"?',
                type: deleteRow.type,
              })
            : t("admin.room_type_delete_confirm", { defaultValue: "Delete this room type?" })
        }
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => deleteId != null && deleteMut.mutate(deleteId)}
        onCancel={() => setDeleteId(null)}
        variant="danger"
      />
      <MessageDialog
        visible={!!successDialog}
        title={successDialog?.title ?? ""}
        message={successDialog?.message ?? ""}
        variant="success"
        onDismiss={() => setSuccessDialog(null)}
      />
      <MessageDialog visible={!!errorDialog} title={errorDialog?.title ?? ""} message={errorDialog?.message ?? ""} variant="error" onDismiss={() => setErrorDialog(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 2 },
  iconBtn: { padding: 6 },
  iconBtnDisabled: { opacity: 0.45 },
});
