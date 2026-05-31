import React, { useCallback, useEffect, useRef, useState } from "react";

import {

  View,

  Text,

  Modal,

  Pressable,

  ScrollView,

  ActivityIndicator,

  StyleSheet,

  Platform,

  Alert,

} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import * as DocumentPicker from "expo-document-picker";



import { Button } from "@/components/ui";

import { colors, radius, spacing, typography } from "@/components/ui/theme";

import {

  commitAdminRoomsImport,

  exportAdminRooms,

  previewAdminRoomsImport,

  type RoomImportCommitResult,

  type RoomImportPreviewResult,

} from "@/services/admin.service";

import { getErrorMessage } from "@/utils/errorHandler";



export interface RoomImportModalProps {

  visible: boolean;

  onClose: () => void;

  onImported: () => void | Promise<void>;

  onExportError?: (message: string) => void;

  labelFor: (key: string, def: string) => string;

}



type Step = "pick" | "preview" | "committing" | "done";



function webDragFile(e: { dataTransfer?: DataTransfer | null; nativeEvent?: { dataTransfer?: DataTransfer | null } }): File | null {

  const dt = e.dataTransfer ?? e.nativeEvent?.dataTransfer;

  return dt?.files?.[0] ?? null;

}



export function RoomImportModal({ visible, onClose, onImported, onExportError, labelFor }: RoomImportModalProps) {

  const [step, setStep] = useState<Step>("pick");

  const [busy, setBusy] = useState(false);

  const [exportBusy, setExportBusy] = useState(false);

  const [preview, setPreview] = useState<RoomImportPreviewResult | null>(null);

  const [commitResult, setCommitResult] = useState<RoomImportCommitResult | null>(null);

  const [pickedFile, setPickedFile] = useState<File | null>(null);

  const [replaceFullInventory, setReplaceFullInventory] = useState(true);

  const [deactivateLegacy, setDeactivateLegacy] = useState(true);

  const [deactivateNonCatalog, setDeactivateNonCatalog] = useState(true);

  const [updateExisting, setUpdateExisting] = useState(false);

  const [withPlatformPrices, setWithPlatformPrices] = useState(true);

  const session = useRef(0);

  const webInputRef = useRef<HTMLInputElement | null>(null);



  const importOptions = useCallback(
    () =>
      replaceFullInventory
        ? {
            replace_inventory: true,
            skip_existing: false,
            deactivate_legacy: true,
            deactivate_non_catalog: true,
            with_platform_prices: withPlatformPrices,
          }
        : {
            replace_inventory: false,
            skip_existing: !updateExisting,
            deactivate_legacy: deactivateLegacy,
            deactivate_non_catalog: deactivateNonCatalog,
            with_platform_prices: withPlatformPrices,
          },
    [replaceFullInventory, updateExisting, deactivateLegacy, deactivateNonCatalog, withPlatformPrices]
  );



  const reset = useCallback(() => {

    setStep("pick");

    setBusy(false);

    setExportBusy(false);

    setPreview(null);

    setCommitResult(null);

    setPickedFile(null);

    setReplaceFullInventory(true);

    setDeactivateLegacy(true);

    setDeactivateNonCatalog(true);

    setUpdateExisting(false);

    setWithPlatformPrices(true);

  }, []);



  useEffect(() => {

    if (visible) {

      session.current += 1;

      reset();

    }

  }, [visible, reset]);



  const handleClose = () => {

    if (busy && step === "committing") return;

    session.current += 1;

    reset();

    onClose();

  };



  const exportBackup = async () => {

    setExportBusy(true);

    try {

      await exportAdminRooms({});

    } catch (err) {

      const msg = getErrorMessage(err);

      if (onExportError) onExportError(msg);

      else Alert.alert(labelFor("common.error", "Error"), msg);

    } finally {

      setExportBusy(false);

    }

  };



  const runPreview = async (file: File) => {

    const sid = session.current;

    setBusy(true);

    setPickedFile(file);

    try {

      const data = await previewAdminRoomsImport(file, importOptions());

      if (sid !== session.current) return;

      setPreview(data);

      setStep("preview");

    } catch (err) {

      if (sid !== session.current) return;

      Alert.alert(labelFor("common.error", "Error"), getErrorMessage(err));

    } finally {

      if (sid === session.current) setBusy(false);

    }

  };



  const pickFile = async () => {

    if (Platform.OS === "web") {

      webInputRef.current?.click();

      return;

    }

    const res = await DocumentPicker.getDocumentAsync({

      type: [

        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",

        "text/csv",

        "application/vnd.ms-excel",

      ],

      copyToCacheDirectory: true,

    });

    if (res.canceled || !res.assets?.[0]) return;

    const asset = res.assets[0];

    const blob = await fetch(asset.uri).then((r) => r.blob());

    const file = new File([blob], asset.name ?? "import.xlsx", { type: asset.mimeType ?? blob.type });

    await runPreview(file);

  };



  const commit = async () => {

    if (!preview?.import_token) return;

    const sid = session.current;

    setStep("committing");

    setBusy(true);

    try {

      const result = await commitAdminRoomsImport(preview.import_token, pickedFile ?? undefined, importOptions());

      if (sid !== session.current) return;

      setCommitResult(result);

      setStep("done");

      await onImported();

    } catch (err) {

      if (sid !== session.current) return;

      Alert.alert(labelFor("common.error", "Error"), getErrorMessage(err));

      setStep("preview");

    } finally {

      if (sid === session.current) setBusy(false);

    }

  };



  return (

    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>

      <View style={styles.backdrop}>

        <View style={styles.card}>

          <View style={styles.header}>

            <Text style={styles.title}>{labelFor("admin.rooms_import_title", "Import room inventory")}</Text>

            <Pressable onPress={handleClose} hitSlop={12}>

              <MaterialCommunityIcons name="close" size={24} color={colors.gray600} />

            </Pressable>

          </View>



          {step === "pick" ? (

            <>

              <Text style={styles.hint}>

                {labelFor(

                  "admin.rooms_import_hint",

                  "Upload the corrected room rates spreadsheet (XLSX/CSV). Preview changes before applying."

                )}

              </Text>

              <Text style={styles.helperSub}>

                {labelFor(

                  "admin.rooms_import_replace_hint",

                  "With Replace full inventory ON, catalog rooms (S01, D01, etc.) sync types and prices; legacy rooms are unlisted and detached from types."

                )}

              </Text>

              <Pressable

                onPress={exportBackup}

                disabled={exportBusy}

                style={[styles.backupBtn, exportBusy && styles.backupBtnDisabled]}

              >

                {exportBusy ? (

                  <ActivityIndicator size="small" color={colors.primary} />

                ) : (

                  <MaterialCommunityIcons name="download-outline" size={18} color={colors.primary} />

                )}

                <Text style={styles.backupBtnText}>

                  {labelFor("admin.rooms_import_backup", "Step 1: Export backup CSV (recommended)")}

                </Text>

              </Pressable>

              <OptionRow
                checked={replaceFullInventory}
                onToggle={() => setReplaceFullInventory((v) => !v)}
                label={labelFor(
                  "admin.rooms_import_replace",
                  "Replace full inventory (unlist all existing + import 71 rooms)"
                )}
              />
              {!replaceFullInventory ? (
                <>
                  <OptionRow
                    checked={deactivateLegacy}
                    onToggle={() => setDeactivateLegacy((v) => !v)}
                    label={labelFor("admin.rooms_import_deactivate_legacy", "Deactivate legacy demo room numbers")}
                  />
                  <OptionRow
                    checked={deactivateNonCatalog}
                    onToggle={() => setDeactivateNonCatalog((v) => !v)}
                    label={labelFor(
                      "admin.rooms_import_deactivate_non_catalog",
                      "Unlist rooms not in import file (e.g. 5041, 6036)"
                    )}
                  />
                  <OptionRow
                    checked={updateExisting}
                    onToggle={() => setUpdateExisting((v) => !v)}
                    label={labelFor("admin.rooms_import_update_existing", "Update existing catalog rooms (prices & details)")}
                  />
                  <OptionRow
                    checked={withPlatformPrices}
                    onToggle={() => setWithPlatformPrices((v) => !v)}
                    label={labelFor("admin.rooms_import_platform_prices", "Seed website platform prices")}
                  />
                </>
              ) : null}
              <Pressable
                style={styles.dropZone}

                onPress={pickFile}

                {...(Platform.OS === "web"

                  ? {

                      onDragOver: (e: React.DragEvent) => e.preventDefault(),

                      onDrop: (e: React.DragEvent) => {

                        e.preventDefault();

                        const f = webDragFile(e);

                        if (f) runPreview(f);

                      },

                    }

                  : {})}

              >

                {busy ? (

                  <ActivityIndicator color={colors.primary} />

                ) : (

                  <>

                    <MaterialCommunityIcons name="file-upload-outline" size={36} color={colors.primary} />

                    <Text style={styles.dropText}>

                      {labelFor("admin.rooms_import_pick", "Step 2: Choose file or drop here")}

                    </Text>

                  </>

                )}

              </Pressable>

              {Platform.OS === "web" ? (

                <input

                  ref={webInputRef as React.RefObject<HTMLInputElement>}

                  type="file"

                  accept=".xlsx,.csv,.xls"

                  style={{ display: "none" }}

                  onChange={(e) => {

                    const f = e.target.files?.[0];

                    if (f) runPreview(f);

                    e.target.value = "";

                  }}

                />

              ) : null}

            </>

          ) : null}



          {step === "preview" && preview ? (

            <>

              <View style={styles.statsRow}>

                <Stat label={labelFor("admin.rooms_import_create", "Create")} value={preview.created} />

                <Stat label={labelFor("admin.rooms_import_update", "Update")} value={preview.updated} />

                <Stat label={labelFor("admin.rooms_import_skip", "Skip")} value={preview.skipped} />

                <Stat label={labelFor("admin.rooms_import_legacy", "Legacy off")} value={preview.legacy_deactivated} />

                <Stat

                  label={labelFor("admin.rooms_import_non_catalog", "Other unlist")}

                  value={preview.non_catalog_deactivated ?? 0}

                />

              </View>

              {preview.import_cache_ok === false ? (
                <View style={styles.fallbackBanner}>
                  <Text style={styles.fallbackBannerText}>
                    {labelFor(
                      "admin.rooms_import_cache_warning",
                      "Server cache unavailable — Apply import will still send your file and options."
                    )}
                  </Text>
                </View>
              ) : null}

              {preview.parse_source === "default_fallback" ? (
                <View style={styles.fallbackBanner}>
                  <Text style={styles.fallbackBannerText}>
                    {labelFor(
                      "admin.rooms_import_fallback_banner",
                      "Could not read all sheet rows; using built-in 71-unit catalog."
                    )}
                  </Text>
                </View>
              ) : null}

              {(preview.catalog_summary ?? []).length > 0 ? (
                <View style={styles.summaryBlock}>
                  <Text style={styles.summaryTitle}>
                    {labelFor("admin.rooms_import_catalog_summary", "Catalog summary")}
                  </Text>
                  {(preview.catalog_summary ?? []).map((item, i) => (
                    <Text key={i} style={styles.summaryRow}>
                      {item.room_type} · {item.qty} × ${item.price_usd} · {item.label}
                    </Text>
                  ))}
                </View>
              ) : null}

              <ScrollView style={styles.previewScroll}>
                {(preview.sample_rows ?? preview.rows ?? []).slice(0, 12).map((row, i) => (
                  <Text key={i} style={styles.previewRow}>
                    {String(row.room_number ?? "")} · {String(row.room_type ?? "")} · {String(row.room_name ?? "")} · $
                    {String(row.websites_price_per_night ?? "")} · {String(row.action ?? "")}
                  </Text>
                ))}
              </ScrollView>

              <View style={styles.footer}>

                <Button title={labelFor("common.cancel", "Cancel")} variant="outline" onPress={() => setStep("pick")} />

                <Button title={labelFor("admin.rooms_import_confirm", "Apply import")} onPress={commit} />

              </View>

            </>

          ) : null}



          {step === "committing" ? (

            <View style={styles.center}>

              <ActivityIndicator size="large" color={colors.primary} />

              <Text style={styles.hint}>{labelFor("admin.rooms_import_committing", "Applying import…")}</Text>

            </View>

          ) : null}



          {step === "done" ? (

            <View style={styles.center}>

              <MaterialCommunityIcons name="check-circle-outline" size={48} color={colors.success} />

              <Text style={styles.hint}>{labelFor("admin.rooms_import_done", "Import completed.")}</Text>

              {commitResult ? (
                <Text style={styles.doneSub}>
                  {`Catalog: ${commitResult.created ?? 0} created, ${commitResult.updated ?? 0} updated. Unlisted ${commitResult.non_catalog_deactivated ?? 0} non-catalog rooms; detached type from ${commitResult.types_detached ?? 0} legacy rooms.`}
                  {(commitResult.orphan_types_removed?.length ?? 0) > 0
                    ? ` Removed unused types: ${(commitResult.orphan_types_removed ?? []).join(", ")}.`
                    : ""}
                </Text>
              ) : null}

              <Text style={styles.doneSub}>

                {labelFor(

                  "admin.rooms_import_done_hint",

                  "Refresh the table and filter by Listed = Yes to verify S01, D01, etc."

                )}

              </Text>

              <Button title={labelFor("common.close", "Close")} onPress={handleClose} />

            </View>

          ) : null}

        </View>

      </View>

    </Modal>

  );

}



function OptionRow({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {

  return (

    <Pressable onPress={onToggle} style={styles.optionRow}>

      <MaterialCommunityIcons

        name={checked ? "checkbox-marked" : "checkbox-blank-outline"}

        size={22}

        color={colors.primary}

      />

      <Text style={styles.optionText}>{label}</Text>

    </Pressable>

  );

}



function Stat({ label, value }: { label: string; value: number }) {

  return (

    <View style={styles.stat}>

      <Text style={styles.statValue}>{value}</Text>

      <Text style={styles.statLabel}>{label}</Text>

    </View>

  );

}



const styles = StyleSheet.create({

  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: spacing[4] },

  card: { backgroundColor: colors.white, borderRadius: radius.xl, padding: spacing[4], maxHeight: "90%" as unknown as number },

  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing[3] },

  title: { ...typography.lg, fontWeight: "800", color: colors.gray900 },

  hint: { ...typography.sm, color: colors.gray600, marginBottom: spacing[3] },

  helperSub: { ...typography.xs, color: colors.gray500, marginBottom: spacing[3], lineHeight: 18 },

  backupBtn: {

    flexDirection: "row",

    alignItems: "center",

    gap: spacing[2],

    paddingVertical: spacing[2],

    paddingHorizontal: spacing[3],

    marginBottom: spacing[3],

    borderRadius: radius.lg,

    borderWidth: 1,

    borderColor: colors.gray200,

    backgroundColor: colors.gray50,

  },

  backupBtnDisabled: { opacity: 0.6 },

  backupBtnText: { ...typography.sm, fontWeight: "700", color: colors.primary, flex: 1 },

  dropZone: {

    borderWidth: 2,

    borderStyle: "dashed",

    borderColor: colors.gray200,

    borderRadius: radius.lg,

    padding: spacing[6],

    alignItems: "center",

    gap: spacing[2],

  },

  dropText: { ...typography.sm, color: colors.primary, fontWeight: "700" },

  optionRow: { flexDirection: "row", alignItems: "center", gap: spacing[2], marginBottom: spacing[2] },

  optionText: { ...typography.sm, color: colors.gray800, flex: 1 },

  statsRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing[3], marginBottom: spacing[3] },

  stat: { minWidth: 72, alignItems: "center" },

  statValue: { ...typography.lg, fontWeight: "800", color: colors.primary },

  statLabel: { ...typography.xs, color: colors.gray500, textAlign: "center" },

  previewScroll: { maxHeight: 220, marginBottom: spacing[3] },

  previewRow: { ...typography.sm, color: colors.gray700, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: colors.gray100 },

  fallbackBanner: {
    marginBottom: spacing[3],
    padding: spacing[3],
    borderRadius: radius.md,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "#fcd34d",
  },

  fallbackBannerText: { ...typography.sm, color: colors.gray800 },

  summaryBlock: { marginBottom: spacing[3], gap: 4 },

  summaryTitle: { ...typography.sm, fontWeight: "800", color: colors.gray900, marginBottom: 4 },

  summaryRow: { ...typography.xs, color: colors.gray600 },

  footer: { flexDirection: "row", justifyContent: "flex-end", gap: spacing[2] },

  center: { alignItems: "center", gap: spacing[3], paddingVertical: spacing[6] },

  doneSub: { ...typography.sm, color: colors.gray500, textAlign: "center", paddingHorizontal: spacing[4] },

});


