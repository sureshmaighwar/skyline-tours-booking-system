/**
 * Admin user types — catalog-style grid, premium add/edit modal, suggested permissions.
 */
import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  RefreshControl,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { SearchBar, Input, ConfirmDialog } from "@/components/ui";
import { MessageDialog } from "@/components/ui/MessageDialog";
import { colors, spacing, radius, typography, shadows } from "@/components/ui/theme";
import {
  AdminPremiumFormModal,
  PremiumModalFieldShell,
  PremiumModalActions,
} from "@/components/admin/AdminPremiumFormModal";
import {
  type AdminUserType,
  getAdminUserTypes,
  createAdminUserType,
  updateAdminUserType,
  deleteAdminUserType,
} from "@/services/admin.service";
import { adminStyles } from "@/styles/adminStyles";
import { getErrorMessage } from "@/utils/errorHandler";

const CARD_ACCENTS = ["#1e40af", "#0d9488", "#7c3aed", "#c2410c", "#0369a1", "#4f46e5"] as const;

function accentForType(type: string): string {
  let h = 0;
  for (let i = 0; i < type.length; i++) h = (h * 31 + type.charCodeAt(i)) | 0;
  return CARD_ACCENTS[Math.abs(h) % CARD_ACCENTS.length];
}

function monogram(type: string): string {
  const t = type.trim();
  if (!t) return "?";
  const parts = t.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return t.slice(0, 2).toUpperCase();
}

export default function AdminUserTypesScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const isWide = width >= 640;
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);

  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<"add" | "edit" | null>(null);
  const [editing, setEditing] = useState<AdminUserType | null>(null);
  const [typeInput, setTypeInput] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [errorDialog, setErrorDialog] = useState<{ title: string; message: string } | null>(null);
  const pageSize = 100;

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["admin", "user-types"],
    queryFn: () => getAdminUserTypes({ page: 1, page_size: pageSize }),
  });

  const rows = useMemo(
    () => (data?.results ?? []).filter((u) => (search.trim() ? u.type.toLowerCase().includes(search.trim().toLowerCase()) : true)),
    [data?.results, search]
  );

  const onMutationError = (e: unknown) => {
    setErrorDialog({ title: t("common.error"), message: getErrorMessage(e) });
  };

  const createMut = useMutation({
    mutationFn: () => createAdminUserType({ type: typeInput.trim() }),
    onSuccess: () => {
      setModal(null);
      setTypeInput("");
      queryClient.invalidateQueries({ queryKey: ["admin", "user-types"] });
    },
    onError: onMutationError,
  });

  const updateMut = useMutation({
    mutationFn: () => updateAdminUserType(editing!.id, { type: typeInput.trim() }),
    onSuccess: () => {
      setModal(null);
      setEditing(null);
      setTypeInput("");
      queryClient.invalidateQueries({ queryKey: ["admin", "user-types"] });
    },
    onError: onMutationError,
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteAdminUserType(id),
    onSuccess: () => {
      setDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "user-types"] });
    },
    onError: onMutationError,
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

  const closeModal = () => {
    setModal(null);
    setEditing(null);
  };

  return (
    <View style={adminStyles.screen}>
      <ScrollView
        contentContainerStyle={[styles.scrollPad, adminStyles.scrollContent]}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} colors={[colors.primary]} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View style={[styles.heroTop, { flexDirection: rowDir }]}>
            <View style={styles.heroTextBlock}>
              <Text style={styles.heroEyebrow}>{t("user_types.hero_eyebrow", { defaultValue: "Identity catalog" })}</Text>
              <Text style={styles.heroTitle}>{t("user_types.title")}</Text>
              <Text style={styles.heroLead}>
                <Text style={styles.heroLeadEm}>{t("user_types.hero_lead", { defaultValue: "Identity layers" })}</Text>
                {` — ${t("user_types.hero_sub", { defaultValue: "Each tile is a sign-in profile class — counts and hints stay live." })}`}
              </Text>
            </View>
            <View style={[styles.heroStatBubble, { flexDirection: rowDir }]}>
              <MaterialCommunityIcons name="shape-outline" size={22} color="#c7d2fe" />
              <Text style={styles.heroStatNum}>{data?.count ?? rows.length}</Text>
            </View>
          </View>
        </View>

        <View style={[styles.toolbar, { flexDirection: rowDir }]}>
          <View style={styles.searchFlex}>
            <SearchBar value={search} onChangeText={setSearch} placeholder={t("user_types.search")} />
          </View>
          <Pressable onPress={openAdd} style={({ pressed }) => [styles.addCta, pressed && styles.addCtaPressed]} accessibilityRole="button">
            <MaterialCommunityIcons name="plus" size={20} color={colors.white} />
            <Text style={styles.addCtaText}>{t("user_types.add")}</Text>
          </Pressable>
        </View>

        {isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : rows.length === 0 ? (
          <View style={styles.emptyCatalog}>
            <MaterialCommunityIcons name="tag-off-outline" size={48} color={colors.gray300} />
            <Text style={styles.emptyTitle}>{t("user_types.empty")}</Text>
          </View>
        ) : (
          <View style={[styles.catalogGrid, isWide && styles.catalogGridWide]}>
            {rows.map((item) => {
              const accent = accentForType(item.type);
              const locked = item.is_system;
              return (
                <View
                  key={item.id}
                  style={[styles.typeCard, isWide && styles.typeCardHalf]}
                >
                  <View style={[styles.typeCardStripe, { backgroundColor: accent }]} />
                  <View style={[styles.typeCardInner, { flexDirection: rowDir }]}>
                    <View style={[styles.monoCircle, { borderColor: accent + "55" }]}>
                      <Text style={[styles.monoText, { color: accent }]}>{monogram(item.type)}</Text>
                    </View>
                    <View style={styles.typeCardBody}>
                      <Text style={styles.typeTitle} numberOfLines={2}>
                        {item.type}
                      </Text>
                      <View style={[styles.badgeRow, { flexDirection: rowDir }]}>
                        <View style={[styles.pill, locked ? styles.pillSystem : styles.pillCustom]}>
                          <Text style={styles.pillText}>{locked ? t("user_types.system") : t("user_types.custom")}</Text>
                        </View>
                        <View style={styles.countPill}>
                          <MaterialCommunityIcons name="account-multiple-outline" size={14} color={colors.primaryDark} />
                          <Text style={styles.countPillText}>{item.user_count ?? 0}</Text>
                        </View>
                      </View>
                      {item.permissions?.length ? (
                        <Text style={styles.permLine} numberOfLines={2}>
                          <Text style={styles.permLabel}>{t("user_types.permissions")}: </Text>
                          {item.permissions.join(" · ")}
                        </Text>
                      ) : (
                        <Text style={styles.permLineMuted}>{t("user_types.permissions_hint_short", { defaultValue: "Permissions follow backend rules for this key." })}</Text>
                      )}
                    </View>
                    <View style={[styles.cardActions, { flexDirection: rowDir }]}>
                      <Pressable
                        onPress={() => openEdit(item)}
                        style={({ pressed }) => [styles.iconPill, styles.iconPillEdit, pressed && styles.iconPillPressed]}
                        disabled={locked}
                        accessibilityLabel={t("common.edit")}
                      >
                        <MaterialCommunityIcons name="pencil-outline" size={20} color={locked ? colors.gray400 : colors.primary} />
                      </Pressable>
                      <Pressable
                        onPress={() => setDeleteId(item.id)}
                        style={({ pressed }) => [styles.iconPill, styles.iconPillDanger, pressed && styles.iconPillPressed]}
                        disabled={locked}
                        accessibilityLabel={t("common.delete")}
                      >
                        <MaterialCommunityIcons name="delete-outline" size={20} color={locked ? colors.gray400 : colors.error} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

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

      <MessageDialog
        visible={!!errorDialog}
        variant="error"
        title={errorDialog?.title ?? ""}
        message={errorDialog?.message ?? ""}
        onDismiss={() => setErrorDialog(null)}
      />

      <AdminPremiumFormModal
        visible={modal !== null}
        onClose={closeModal}
        accent="catalog"
        icon={modal === "add" ? "plus-circle-outline" : "square-edit-outline"}
        title={modal === "add" ? t("user_types.add") : t("user_types.edit")}
        subtitle={t("user_types.premium_modal_sub", {
          defaultValue: "Type keys map to roles in the backend — choose a clear, stable identifier.",
        })}
        footer={
          <PremiumModalActions
            cancelLabel={t("common.cancel")}
            onCancel={closeModal}
            confirmLabel={t("common.save")}
            onConfirm={save}
            confirmLoading={createMut.isPending || updateMut.isPending}
            confirmDisabled={!typeInput.trim()}
          />
        }
      >
        <PremiumModalFieldShell>
          <Input
            containerClassName="mb-0"
            label={t("user_types.type_key")}
            value={typeInput}
            onChangeText={setTypeInput}
            placeholder="e.g. concierge"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </PremiumModalFieldShell>
        <View style={styles.hintPanel}>
          <MaterialCommunityIcons name="information-outline" size={20} color="#7c3aed" />
          <View style={{ flex: 1 }}>
            <Text style={styles.hintTitle}>{t("user_types.permissions_hint_title", { defaultValue: "How permissions work" })}</Text>
            <Text style={styles.hintBody}>{t("user_types.permissions_hint")}</Text>
            <Text style={[styles.hintBody, { marginTop: spacing[2] }]}>{t("user_types.permissions_readonly")}</Text>
          </View>
        </View>
      </AdminPremiumFormModal>
    </View>
  );
}

const styles = StyleSheet.create({
  scrollPad: { paddingBottom: spacing[10] },
  hero: {
    borderRadius: radius["2xl"],
    padding: spacing[5],
    marginBottom: spacing[4],
    backgroundColor: "#1e1b4b",
    overflow: "hidden",
    ...(Platform.OS === "web" ? ({ boxShadow: "0 20px 50px rgba(30, 27, 75, 0.35)" } as object) : shadows.lg),
  },
  heroTop: { alignItems: "flex-start", justifyContent: "space-between", gap: spacing[4] },
  heroTextBlock: { flex: 1, minWidth: 0 },
  heroEyebrow: { ...typography.xs, fontWeight: "800", color: "#a5b4fc", letterSpacing: 1.5, textTransform: "uppercase" },
  heroTitle: { ...typography["2xl"], fontWeight: "800", color: colors.white, marginTop: spacing[2], letterSpacing: -0.5 },
  heroLead: { ...typography.sm, color: "#c7d2fe", marginTop: spacing[3], lineHeight: 22, maxWidth: 560 },
  heroLeadEm: { fontStyle: "italic", fontWeight: "700", color: "#e0e7ff" },
  heroStatBubble: {
    alignItems: "center",
    gap: spacing[2],
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
  },
  heroStatNum: { ...typography.xl, fontWeight: "800", color: colors.white },
  toolbar: {
    alignItems: "center",
    gap: spacing[3],
    marginBottom: spacing[4],
    flexWrap: "wrap",
  },
  searchFlex: { flex: 1, minWidth: 200 },
  addCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[5],
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    borderWidth: 1,
    borderColor: colors.primaryDark,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 10px 28px rgba(30, 64, 175, 0.4)" } as object) : {}),
  },
  addCtaPressed: { opacity: 0.9 },
  addCtaText: { ...typography.sm, fontWeight: "800", color: colors.white, letterSpacing: 0.2 },
  loadingWrap: { paddingVertical: spacing[10], alignItems: "center" },
  emptyCatalog: { paddingVertical: spacing[10], alignItems: "center" },
  emptyTitle: { ...typography.sm, color: colors.gray500, marginTop: spacing[3], textAlign: "center" },
  catalogGrid: { gap: spacing[3] },
  catalogGridWide: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  typeCard: {
    marginBottom: spacing[3],
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(148, 163, 184, 0.35)",
    alignSelf: "stretch",
    ...(Platform.OS === "web" ? ({ boxShadow: "0 4px 24px rgba(15, 23, 42, 0.07)" } as object) : shadows.sm),
  },
  typeCardHalf: {
    width: "48%",
    maxWidth: 420,
    flexGrow: 0,
  },
  typeCardStripe: { height: 4, width: "100%" },
  typeCardInner: { padding: spacing[4], alignItems: "flex-start", gap: spacing[3] },
  monoCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.gray50,
    borderWidth: 2,
  },
  monoText: { ...typography.lg, fontWeight: "800" },
  typeCardBody: { flex: 1, minWidth: 0 },
  typeTitle: { ...typography.lg, fontWeight: "800", color: colors.gray900, letterSpacing: -0.2 },
  badgeRow: { flexWrap: "wrap", alignItems: "center", gap: spacing[2], marginTop: spacing[1] },
  pill: { paddingHorizontal: spacing[2], paddingVertical: 4, borderRadius: radius.full },
  pillSystem: { backgroundColor: "#fef3c7" },
  pillCustom: { backgroundColor: "#e0f2fe" },
  pillText: { ...typography.xs, fontWeight: "800", color: colors.gray800 },
  countPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing[2],
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "rgba(30, 64, 175, 0.15)",
  },
  countPillText: { ...typography.xs, fontWeight: "800", color: colors.primaryDark },
  permLine: { ...typography.xs, color: colors.gray600, marginTop: spacing[2], lineHeight: 18 },
  permLabel: { fontWeight: "700", color: colors.gray700 },
  permLineMuted: { ...typography.xs, color: colors.gray400, marginTop: spacing[2], fontStyle: "italic" },
  cardActions: { alignItems: "center", gap: spacing[2] },
  iconPill: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  iconPillEdit: { backgroundColor: "#eff6ff", borderColor: "rgba(30, 64, 175, 0.2)" },
  iconPillDanger: { backgroundColor: "#fef2f2", borderColor: "rgba(239, 68, 68, 0.2)" },
  iconPillPressed: { opacity: 0.85 },
  hintPanel: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing[3],
    marginTop: spacing[2],
    padding: spacing[3],
    borderRadius: radius.lg,
    backgroundColor: "rgba(124, 58, 237, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(124, 58, 237, 0.12)",
  },
  hintTitle: { ...typography.sm, fontWeight: "800", color: colors.gray900, marginBottom: spacing[1] },
  hintBody: { ...typography.xs, color: colors.gray600, lineHeight: 18 },
});
