/**
 * Admin user types: list, create, edit, delete (non-system), view suggested permissions.
 */
import React, { useState } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  RefreshControl,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { SearchBar, Button, Input, ConfirmDialog } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors } from "@/components/ui/theme";
import {
  type AdminUserType,
  getAdminUserTypes,
  createAdminUserType,
  updateAdminUserType,
  deleteAdminUserType,
} from "@/services/admin.service";
import { adminStyles } from "@/styles/adminStyles";
import { getErrorMessage } from "@/utils/errorHandler";

export default function AdminUserTypesScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<"add" | "edit" | null>(null);
  const [editing, setEditing] = useState<AdminUserType | null>(null);
  const [typeInput, setTypeInput] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const pageSize = 30;

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["admin", "user-types"],
    queryFn: () => getAdminUserTypes({ page: 1, page_size: pageSize }),
  });

  const rows = (data?.results ?? []).filter((u) =>
    search.trim() ? u.type.toLowerCase().includes(search.trim().toLowerCase()) : true
  );

  const createMut = useMutation({
    mutationFn: () => createAdminUserType({ type: typeInput.trim() }),
    onSuccess: () => {
      setModal(null);
      setTypeInput("");
      queryClient.invalidateQueries({ queryKey: ["admin", "user-types"] });
    },
    onError: (e) => Alert.alert(t("errors.server_error"), getErrorMessage(e)),
  });

  const updateMut = useMutation({
    mutationFn: () => updateAdminUserType(editing!.id, { type: typeInput.trim() }),
    onSuccess: () => {
      setModal(null);
      setEditing(null);
      setTypeInput("");
      queryClient.invalidateQueries({ queryKey: ["admin", "user-types"] });
    },
    onError: (e) => Alert.alert(t("errors.server_error"), getErrorMessage(e)),
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteAdminUserType(id),
    onSuccess: () => {
      setDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "user-types"] });
    },
    onError: (e) => Alert.alert(t("errors.server_error"), getErrorMessage(e)),
  });

  const openAdd = () => {
    setTypeInput("");
    setEditing(null);
    setModal("add");
  };

  const openEdit = (u: AdminUserType) => {
    setEditing(u);
    setTypeInput(u.type);
    setModal("edit");
  };

  const save = () => {
    if (!typeInput.trim()) return;
    if (modal === "add") createMut.mutate();
    else if (modal === "edit" && editing) updateMut.mutate();
  };

  return (
    <View style={adminStyles.screen}>
      <View style={[styles.headerRow, { flexDirection: rowDir }]}>
        <View style={[adminStyles.searchBarWrap, { flex: 1 }]}>
          <SearchBar value={search} onChangeText={setSearch} placeholder={t("user_types.search")} />
        </View>
        <Button title={t("user_types.add")} onPress={openAdd} size="sm" style={styles.addBtn} />
      </View>
      {data?.count != null && (
        <Text style={[adminStyles.statLabel, { marginBottom: 8 }]}>
          {t("admin.total_count")}: {data.count}
        </Text>
      )}
      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={adminStyles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            <View style={adminStyles.emptyState}>
              <Text style={adminStyles.emptyStateText}>{t("user_types.empty")}</Text>
            </View>
          }
          renderItem={({ item, index }: { item: AdminUserType; index: number }) => (
            <FadeInViewDelayed delayMs={Math.min(index * 40, 200)}>
              <View style={[adminStyles.card, { flexDirection: rowDir }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>{item.type}</Text>
                  <Text style={adminStyles.statLabel}>
                    {item.is_system ? t("user_types.system") : t("user_types.custom")} · {t("user_types.users")}:{" "}
                    {item.user_count ?? 0}
                  </Text>
                  {item.permissions?.length ? (
                    <Text style={[adminStyles.statLabel, { marginTop: 4 }]} numberOfLines={3}>
                      {t("user_types.permissions")}: {item.permissions.join(", ")}
                    </Text>
                  ) : null}
                </View>
                <View style={[styles.iconRow, { flexDirection: rowDir }]}>
                  <Pressable onPress={() => openEdit(item)} style={styles.iconBtn} disabled={item.is_system}>
                    <MaterialCommunityIcons
                      name="pencil-outline"
                      size={22}
                      color={item.is_system ? colors.gray400 : colors.primary}
                    />
                  </Pressable>
                  <Pressable onPress={() => setDeleteId(item.id)} style={styles.iconBtn} disabled={item.is_system}>
                    <MaterialCommunityIcons
                      name="delete-outline"
                      size={22}
                      color={item.is_system ? colors.gray400 : colors.error}
                    />
                  </Pressable>
                </View>
              </View>
            </FadeInViewDelayed>
          )}
        />
      )}

      <ConfirmDialog
        visible={deleteId != null}
        title={t("common.delete")}
        message={t("user_types.delete_confirm")}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => deleteId != null && deleteMut.mutate(deleteId)}
        onCancel={() => setDeleteId(null)}
        variant="danger"
      />

      <Modal visible={modal !== null} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalContent}>
            <Text style={adminStyles.sectionTitle}>
              {modal === "add" ? t("user_types.add") : t("user_types.edit")}
            </Text>
            <Input
              label={t("user_types.type_key")}
              value={typeInput}
              onChangeText={setTypeInput}
              placeholder="e.g. concierge"
              autoCapitalize="none"
            />
            <Text style={[adminStyles.statLabel, { marginBottom: 8 }]}>{t("user_types.permissions_hint")}</Text>
            <Text style={[adminStyles.statLabel, { marginBottom: 12 }]}>{t("user_types.permissions_readonly")}</Text>
            <View style={[styles.modalActions, { flexDirection: rowDir }]}>
              <Button
                title={t("common.cancel")}
                variant="outline"
                onPress={() => {
                  setModal(null);
                  setEditing(null);
                }}
              />
              <Button
                title={t("common.save")}
                onPress={save}
                isLoading={createMut.isPending || updateMut.isPending}
              />
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  addBtn: { minWidth: 100 },
  iconRow: { alignItems: "center", gap: 8 },
  iconBtn: { padding: 8 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 24 },
  modalContent: { backgroundColor: "#fff", borderRadius: 16, padding: 24, maxHeight: "90%" },
  modalActions: { marginTop: 16, gap: 12 },
});
