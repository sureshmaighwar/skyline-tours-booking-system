/**
 * Amenities catalog — admin CRUD inside catalog hub modal.
 */
import React, { useEffect, useMemo, useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView } from "react-native";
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
import { AMENITY_PLATFORM_FLAG_OPTIONS } from "@/components/admin/catalog/amenityPlatformFlags";
import { CATALOG_SEARCH_DEBOUNCE_MS } from "@/components/admin/catalog/catalogUtils";
import {
  createAdminAmenity,
  deleteAdminAmenity,
  getAdminAmenitiesPaginated,
  updateAdminAmenity,
  type AdminAmenityRecord,
} from "@/services/admin.service";
import { getErrorMessage } from "@/utils/errorHandler";
import { invalidateRoomCatalog } from "@/utils/catalogInvalidation";

export function AmenitiesCatalogPanel() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [ordering, setOrdering] = useState("sort_order,name");
  const [activeFilter, setActiveFilter] = useState<boolean | undefined>(undefined);
  const [modal, setModal] = useState<"add" | "edit" | null>(null);
  const [editing, setEditing] = useState<AdminAmenityRecord | null>(null);
  const [form, setForm] = useState({
    name: "",
    code: "",
    description: "",
    platform_flag: "",
    sort_order: "0",
    is_active: true,
  });
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [errorDialog, setErrorDialog] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    const h = setTimeout(() => setDebouncedSearch(searchInput.trim()), CATALOG_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(h);
  }, [searchInput]);

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["admin", "amenities", debouncedSearch, ordering, activeFilter],
    queryFn: () =>
      getAdminAmenitiesPaginated({
        page: 1,
        page_size: 100,
        search: debouncedSearch || undefined,
        ordering,
        is_active: activeFilter,
      }),
  });

  const rows = useMemo(() => data?.results ?? [], [data?.results]);
  const onErr = (e: unknown) => setErrorDialog({ title: t("common.error"), message: getErrorMessage(e) });

  const buildPayload = () => ({
    name: form.name.trim(),
    code: form.code.trim().toLowerCase().replace(/\s+/g, "_"),
    description: form.description.trim(),
    platform_flag: form.platform_flag.trim() || null,
    sort_order: parseInt(form.sort_order, 10) || 0,
    is_active: form.is_active,
  });

  const saveMut = useMutation({
    mutationFn: () =>
      modal === "edit" && editing ? updateAdminAmenity(editing.id, buildPayload()) : createAdminAmenity(buildPayload()),
    onSuccess: () => {
      setModal(null);
      setEditing(null);
      invalidateRoomCatalog(queryClient);
    },
    onError: onErr,
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteAdminAmenity(id),
    onSuccess: () => {
      setDeleteId(null);
      invalidateRoomCatalog(queryClient);
    },
    onError: onErr,
  });

  const openAdd = () => {
    setForm({ name: "", code: "", description: "", platform_flag: "", sort_order: "0", is_active: true });
    setEditing(null);
    setModal("add");
  };

  const openEdit = (row: AdminAmenityRecord) => {
    setEditing(row);
    setForm({
      name: row.name,
      code: row.code,
      description: row.description ?? "",
      platform_flag: row.platform_flag ?? "",
      sort_order: String(row.sort_order ?? 0),
      is_active: row.is_active !== false,
    });
    setModal("edit");
  };

  const columns = [
    { id: "name", label: t("admin.amenity_col_name", { defaultValue: "Name" }), flex: 1.5, minWidth: 100, sortKey: "name" },
    { id: "code", label: t("admin.amenity_col_code", { defaultValue: "Code" }), flex: 1, minWidth: 80, sortKey: "code" },
    { id: "ota", label: t("admin.amenity_col_ota", { defaultValue: "OTA flag" }), width: 100 },
    { id: "rooms", label: t("admin.amenity_col_rooms", { defaultValue: "Rooms" }), width: 56, align: "center" as const },
    { id: "actions", label: t("admin.room_type_col_actions", { defaultValue: "Actions" }), width: 88, align: "right" as const },
  ];

  const filterChips = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={styles.filterRow}>
        {[
          { key: "all", value: undefined as boolean | undefined },
          { key: "active", value: true },
          { key: "inactive", value: false },
        ].map((f) => (
          <Pressable
            key={f.key}
            onPress={() => setActiveFilter(f.value)}
            style={[styles.filterChip, activeFilter === f.value && styles.filterChipOn]}
          >
            <Text style={[styles.filterChipText, activeFilter === f.value && styles.filterChipTextOn]}>
              {f.key === "all" ? t("common.all") : f.key === "active" ? t("common.active", { defaultValue: "Active" }) : t("common.inactive", { defaultValue: "Inactive" })}
            </Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );

  return (
    <View>
      <Text style={styles.hint}>
        {t("admin.amenities_modal_hint", {
          defaultValue:
            "Amenities with an OTA flag sync to platform columns. Custom amenities apply via room assignment only.",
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
          { key: "name", label: t("admin.amenity_col_name", { defaultValue: "Name" }) },
          { key: "sort_order", label: t("admin.sort_order", { defaultValue: "Order" }) },
        ]}
        addLabel={t("admin.add_amenity", { defaultValue: "Add amenity" })}
        onAdd={openAdd}
        filtersSlot={filterChips}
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
            <CatalogTableCell flex={1.5} minWidth={100}>
              <Text style={[styles.nameText, row.is_active === false && styles.inactiveText]} numberOfLines={1}>
                {row.name}
              </Text>
            </CatalogTableCell>
            <CatalogTableCell flex={1} minWidth={80}>
              {row.code}
            </CatalogTableCell>
            <CatalogTableCell width={100}>
              {row.platform_flag ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText} numberOfLines={1}>
                    {row.platform_flag}
                  </Text>
                </View>
              ) : (
                "—"
              )}
            </CatalogTableCell>
            <CatalogTableCell width={56} align="center">
              {String(row.room_count ?? 0)}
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
        icon="sofa"
        title={modal === "add" ? t("admin.add_amenity", { defaultValue: "Add amenity" }) : t("common.edit")}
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
          <Input label={t("admin.amenity_col_name", { defaultValue: "Name" })} value={form.name} onChangeText={(v) => setForm((f) => ({ ...f, name: v }))} />
        </PremiumModalFieldShell>
        <PremiumModalFieldShell>
          <Input
            label={t("admin.amenity_col_code", { defaultValue: "Code" })}
            value={form.code}
            onChangeText={(v) => setForm((f) => ({ ...f, code: v }))}
            autoCapitalize="none"
          />
        </PremiumModalFieldShell>
        <PremiumModalFieldShell>
          <Text style={styles.fieldLabel}>{t("admin.amenity_col_ota", { defaultValue: "OTA platform flag" })}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.flagRow}>
              {AMENITY_PLATFORM_FLAG_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.value || "none"}
                  onPress={() => setForm((f) => ({ ...f, platform_flag: opt.value }))}
                  style={[styles.flagChip, form.platform_flag === opt.value && styles.flagChipOn]}
                >
                  <Text style={[styles.flagChipText, form.platform_flag === opt.value && styles.flagChipTextOn]} numberOfLines={1}>
                    {opt.value ? opt.label : t("admin.amenity_no_ota", { defaultValue: "None" })}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </PremiumModalFieldShell>
        <PremiumModalFieldShell>
          <Input label={t("common.description")} value={form.description} onChangeText={(v) => setForm((f) => ({ ...f, description: v }))} />
        </PremiumModalFieldShell>
        <PremiumModalFieldShell>
          <Input
            label={t("admin.sort_order", { defaultValue: "Sort order" })}
            value={form.sort_order}
            onChangeText={(v) => setForm((f) => ({ ...f, sort_order: v }))}
            keyboardType="number-pad"
          />
        </PremiumModalFieldShell>
        <PremiumModalFieldShell>
          <Pressable onPress={() => setForm((f) => ({ ...f, is_active: !f.is_active }))} style={styles.activeRow}>
            <MaterialCommunityIcons
              name={form.is_active ? "checkbox-marked" : "checkbox-blank-outline"}
              size={22}
              color={form.is_active ? colors.primary : colors.gray400}
            />
            <Text style={styles.activeLabel}>{t("common.active", { defaultValue: "Active" })}</Text>
          </Pressable>
        </PremiumModalFieldShell>
      </AdminPremiumFormModal>

      <ConfirmDialog
        visible={deleteId != null}
        title={t("common.delete")}
        message={t("admin.amenity_delete_confirm", { defaultValue: "Delete this amenity?" })}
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
  filterRow: { flexDirection: "row", gap: spacing[2], paddingBottom: spacing[1] },
  filterChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.gray200,
  },
  filterChipOn: { borderColor: colors.primary, backgroundColor: "#eff6ff" },
  filterChipText: { ...typography.xs, color: colors.gray700, fontWeight: "600" },
  filterChipTextOn: { color: colors.primaryDark, fontWeight: "800" },
  nameText: { ...typography.sm, fontWeight: "600", color: colors.gray800 },
  inactiveText: { color: colors.gray400, textDecorationLine: "line-through" },
  badge: {
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.gray100,
    maxWidth: 96,
  },
  badgeText: { ...typography.xs, color: colors.gray700, fontWeight: "600" },
  actions: { flexDirection: "row", justifyContent: "flex-end" },
  iconBtn: { padding: 6 },
  fieldLabel: { ...typography.sm, fontWeight: "700", color: colors.gray700, marginBottom: 6 },
  flagRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] },
  flagChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.gray200,
  },
  flagChipOn: { borderColor: colors.primary, backgroundColor: "#eff6ff" },
  flagChipText: { ...typography.xs, color: colors.gray700 },
  flagChipTextOn: { color: colors.primaryDark, fontWeight: "700" },
  activeRow: { flexDirection: "row", alignItems: "center", gap: spacing[2] },
  activeLabel: { ...typography.sm, fontWeight: "600", color: colors.gray800 },
});
