import React, { useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { Input, RoomImageUpload, MessageDialog } from "@/components/ui";
import {
  AdminPremiumFormModal,
  PremiumModalActions,
  PremiumModalFieldShell,
} from "@/components/admin/AdminPremiumFormModal";
import { colors, radius, spacing, typography } from "@/components/ui/theme";
import { CatalogManageButtonRow } from "@/components/admin/catalog/CatalogManageButtonRow";
import {
  STATUS_OPTIONS,
  type RoomFormState,
  roomTypeLabel,
  statusSlugLabel,
} from "./roomFormUtils";

export interface RoomFormModalProps {
  visible: boolean;
  mode: "add" | "view" | "edit" | null;
  form: RoomFormState;
  setForm: React.Dispatch<React.SetStateAction<RoomFormState>>;
  roomTypeId: string;
  setRoomTypeId: (id: string) => void;
  roomTypes: { id: number; type?: string; name?: string; default_price_usd?: string | number | null }[];
  onRoomTypeSelect?: (id: string) => void;
  roomTypesLoading?: boolean;
  amenities: { id: number; name?: string }[];
  amenitiesLoading?: boolean;
  saveError: Record<string, string[]> | string | null;
  saving?: boolean;
  contentMaxWidth: number;
  rowDir: "row" | "row-reverse";
  onClose: () => void;
  onSave: () => void;
  onOpenRoomTypesCatalog?: () => void;
  onOpenBuildingsCatalog?: () => void;
  onOpenAmenitiesCatalog?: () => void;
}

function FieldLabelWithInfo({ label, tip }: { label: string; tip: string }) {
  const [tipOpen, setTipOpen] = useState(false);
  return (
    <View style={styles.labelRow}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Pressable onPress={() => setTipOpen(true)} hitSlop={8}>
        <MaterialCommunityIcons name="information-outline" size={18} color={colors.gray500} />
      </Pressable>
      <MessageDialog visible={tipOpen} title={label} message={tip} variant="info" onDismiss={() => setTipOpen(false)} />
    </View>
  );
}

export function RoomFormModal({
  visible,
  mode,
  form,
  setForm,
  roomTypeId,
  setRoomTypeId,
  onRoomTypeSelect,
  roomTypes,
  roomTypesLoading,
  amenities,
  amenitiesLoading,
  saveError,
  saving,
  contentMaxWidth,
  rowDir,
  onClose,
  onSave,
  onOpenRoomTypesCatalog,
  onOpenBuildingsCatalog,
  onOpenAmenitiesCatalog,
}: RoomFormModalProps) {
  const { t } = useTranslation();
  const readOnly = mode === "view";
  const title = mode === "add" ? t("admin.add_room") : mode === "view" ? t("common.view") : t("common.edit");

  return (
    <AdminPremiumFormModal
      visible={visible}
      onClose={onClose}
      accent="catalog"
      icon="door-sliding"
      title={title}
      subtitle={
        mode === "add"
          ? t("admin.rooms_modal_subtitle_add")
          : mode === "view"
            ? t("admin.rooms_modal_subtitle_view")
            : t("admin.rooms_modal_subtitle_edit")
      }
      contentMaxWidth={contentMaxWidth}
      animationType="fade"
      footer={
        <PremiumModalActions
          cancelLabel={mode === "view" ? t("common.close") : t("common.cancel")}
          onCancel={onClose}
          confirmLabel={t("common.save")}
          onConfirm={onSave}
          confirmLoading={saving}
          hideConfirm={mode === "view"}
        />
      }
    >
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={[styles.grid, { flexDirection: rowDir }]}>
          <View style={styles.gridItem}>
            <PremiumModalFieldShell>
              <FieldLabelWithInfo label={t("rooms.room_number")} tip={t("admin.rooms_tip_number")} />
              <Input label="" value={form.room_number} onChangeText={(v) => setForm((f) => ({ ...f, room_number: v }))} editable={!readOnly} />
            </PremiumModalFieldShell>
          </View>
          <View style={styles.gridItem}>
            <PremiumModalFieldShell>
              <FieldLabelWithInfo label={t("rooms.floor")} tip={t("admin.rooms_tip_floor")} />
              <Input label="" value={form.floor_number} onChangeText={(v) => setForm((f) => ({ ...f, floor_number: v }))} editable={!readOnly} keyboardType="numeric" />
            </PremiumModalFieldShell>
          </View>
        </View>

        <PremiumModalFieldShell>
          <FieldLabelWithInfo label={t("rooms.filters.room_type", { defaultValue: "Room type" })} tip={t("admin.rooms_tip_type", { defaultValue: "Pricing tier / browse category." })} />
          {roomTypesLoading ? (
            <Text style={styles.helper}>{t("common.loading")}</Text>
          ) : (
            <View style={[styles.typeRow, { flexDirection: rowDir }]}>
              {roomTypes.map((rt) => {
                const active = roomTypeId === String(rt.id);
                return (
                  <Pressable
                    key={rt.id}
                    onPress={() => {
                      if (readOnly) return;
                      const id = String(rt.id);
                      if (onRoomTypeSelect) onRoomTypeSelect(id);
                      else setRoomTypeId(id);
                    }}
                    style={[styles.typeCard, active && styles.typeCardActive]}
                  >
                    <Text style={[styles.typeCardText, active && styles.typeCardTextActive]} numberOfLines={2}>
                      {roomTypeLabel(rt)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          {!readOnly ? (
            <CatalogManageButtonRow
              rowDir={rowDir}
              buttons={[
                ...(onOpenRoomTypesCatalog
                  ? [
                      {
                        id: "types",
                        label: t("admin.manage_room_types", { defaultValue: "Manage types" }),
                        icon: "shape-outline" as const,
                        onPress: onOpenRoomTypesCatalog,
                      },
                    ]
                  : []),
                ...(onOpenBuildingsCatalog
                  ? [
                      {
                        id: "buildings",
                        label: t("admin.manage_buildings_floors", { defaultValue: "Buildings & floors" }),
                        icon: "office-building-outline" as const,
                        onPress: onOpenBuildingsCatalog,
                      },
                    ]
                  : []),
              ]}
            />
          ) : null}
        </PremiumModalFieldShell>

        <View style={[styles.grid, { flexDirection: rowDir }]}>
          <View style={styles.gridItem}>
            <PremiumModalFieldShell>
              <FieldLabelWithInfo label={t("rooms.price_per_night")} tip={t("admin.rooms_tip_price")} />
              <Input label="" value={form.price_per_night} onChangeText={(v) => setForm((f) => ({ ...f, price_per_night: v }))} editable={!readOnly} keyboardType="decimal-pad" />
            </PremiumModalFieldShell>
          </View>
          <View style={styles.gridItem}>
            <PremiumModalFieldShell>
              <FieldLabelWithInfo label={t("admin.max_occupancy")} tip={t("admin.rooms_tip_occ")} />
              <Input label="" value={form.max_occupancy} onChangeText={(v) => setForm((f) => ({ ...f, max_occupancy: v }))} editable={!readOnly} keyboardType="numeric" />
            </PremiumModalFieldShell>
          </View>
        </View>

        <PremiumModalFieldShell>
          <FieldLabelWithInfo label={t("common.description")} tip={t("admin.rooms_tip_desc")} />
          <Input
            label=""
            value={form.description}
            onChangeText={(v) => setForm((f) => ({ ...f, description: v }))}
            editable={!readOnly}
            placeholder={t("admin.rooms_desc_placeholder")}
          />
        </PremiumModalFieldShell>

        <RoomImageUpload value={form.imageUrls} onChange={(urls) => setForm((f) => ({ ...f, imageUrls: urls }))} disabled={readOnly} showUrlFallback />

        <PremiumModalFieldShell>
          <FieldLabelWithInfo label={t("rooms.amenities")} tip={t("admin.rooms_tip_amenities_db")} />
          {amenitiesLoading ? (
            <Text style={styles.helper}>{t("common.loading")}</Text>
          ) : (
            <View style={[styles.chipRow, { flexDirection: rowDir }]}>
              {amenities.map((a) => {
                const on = form.amenity_ids.includes(a.id);
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => {
                      if (readOnly) return;
                      setForm((f) => {
                        const next = new Set(f.amenity_ids);
                        if (next.has(a.id)) next.delete(a.id);
                        else next.add(a.id);
                        return { ...f, amenity_ids: Array.from(next).sort((x, y) => x - y) };
                      });
                    }}
                    style={[styles.chip, on && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{a.name ?? `#${a.id}`}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          {!readOnly && onOpenAmenitiesCatalog ? (
            <CatalogManageButtonRow
              rowDir={rowDir}
              buttons={[
                {
                  id: "amenities",
                  label: t("admin.manage_amenities", { defaultValue: "Manage amenities" }),
                  icon: "sofa-outline",
                  onPress: onOpenAmenitiesCatalog,
                },
              ]}
            />
          ) : null}
        </PremiumModalFieldShell>

        {!readOnly ? (
          <PremiumModalFieldShell>
            <FieldLabelWithInfo label={t("admin.room_status")} tip={t("admin.rooms_tip_status")} />
            <View style={[styles.chipRow, { flexDirection: rowDir }]}>
              {STATUS_OPTIONS.map((st) => (
                <Pressable key={st} onPress={() => setForm((f) => ({ ...f, status: st }))} style={[styles.chip, form.status === st && styles.chipOn]}>
                  <Text style={[styles.chipText, form.status === st && styles.chipTextOn]}>{statusSlugLabel(t, st)}</Text>
                </Pressable>
              ))}
            </View>
          </PremiumModalFieldShell>
        ) : null}

        {saveError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorTitle}>{t("common.error")}</Text>
            {typeof saveError === "string" ? (
              <Text style={styles.errorText}>{saveError}</Text>
            ) : (
              Object.entries(saveError).map(([field, messages]) => (
                <Text key={field} style={styles.errorText}>
                  {field}: {Array.isArray(messages) ? messages.join(", ") : String(messages)}
                </Text>
              ))
            )}
          </View>
        ) : null}
      </ScrollView>
    </AdminPremiumFormModal>
  );
}

const styles = StyleSheet.create({
  grid: { gap: spacing[3], flexWrap: "wrap" },
  gridItem: { flex: 1, minWidth: 140 },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  fieldLabel: { ...typography.sm, fontWeight: "700", color: colors.gray800 },
  helper: { ...typography.sm, color: colors.gray500 },
  typeRow: { flexWrap: "wrap", gap: spacing[2] },
  typeCard: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.gray200,
    backgroundColor: colors.white,
    minWidth: 88,
  },
  typeCardActive: { backgroundColor: colors.primary, borderColor: colors.primaryDark },
  typeCardText: { ...typography.sm, fontWeight: "700", color: colors.primary },
  typeCardTextActive: { color: colors.white },
  chipRow: { flexWrap: "wrap", gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.full, backgroundColor: colors.gray100 },
  chipOn: { backgroundColor: "#eff6ff", borderWidth: 1, borderColor: colors.primary },
  chipText: { ...typography.sm, color: colors.gray700, fontWeight: "600" },
  chipTextOn: { color: colors.primaryDark },
  errorBox: { marginTop: spacing[3], padding: spacing[3], borderRadius: radius.md, backgroundColor: "#fef2f2" },
  errorTitle: { ...typography.sm, fontWeight: "800", color: colors.error },
  errorText: { ...typography.sm, color: colors.error, marginTop: 4 },
});
