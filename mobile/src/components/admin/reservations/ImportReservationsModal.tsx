import React, { createElement, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Modal,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Platform,
  Alert,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";

import { Button } from "@/components/ui";
import { colors, radius, spacing, typography } from "@/components/ui/theme";
import {
  type BookingComImportCommitResult,
  type BookingComImportPreviewResult,
  type BookingComImportPreviewRow,
  type BookingComImportRowResult,
  commitBookingComImport,
  downloadAdminExport,
  previewBookingComImport,
} from "@/services/admin.service";
import { getErrorMessage } from "@/utils/errorHandler";

export interface ImportReservationsModalProps {
  visible: boolean;
  onClose: () => void;
  /** Called after a successful commit; may return a Promise (e.g. refetch list). */
  onImported: () => void | Promise<void>;
  labelFor: (key: string, def: string) => string;
}

type Step = "pick" | "preview" | "committing" | "done";

const PREVIEW_PAGE_SIZE = 10;

function humanizeImportColumnKey(key: string): string {
  if (!key) return "";
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Web: RN Web may not bubble drag events from inner Views; handle drop on the modal backdrop. */
function webDragEventFiles(e: {
  dataTransfer?: DataTransfer | null;
  nativeEvent?: { dataTransfer?: DataTransfer | null };
}): File | null {
  const dt = e.dataTransfer ?? e.nativeEvent?.dataTransfer;
  const f = dt?.files?.[0];
  return f ?? null;
}

export function ImportReservationsModal({ visible, onClose, onImported, labelFor }: ImportReservationsModalProps) {
  const [step, setStep] = useState<Step>("pick");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<BookingComImportPreviewResult | null>(null);
  const [previewPage, setPreviewPage] = useState(0);
  const [commitResult, setCommitResult] = useState<BookingComImportCommitResult | null>(null);
  const [optCreateUsers, setOptCreateUsers] = useState(true);
  const [optCreateTransactions, setOptCreateTransactions] = useState(true);
  const [optForce, setOptForce] = useState(true);
  /** Best-effort progress while the single commit request runs (no WebSocket). */
  const [commitProgress, setCommitProgress] = useState<{ current: number; total: number } | null>(null);
  /** Invalidate in-flight preview when modal closes or reopens. */
  const importSession = useRef(0);
  const webFileInputRef = useRef<HTMLInputElement | null>(null);
  const commitProgressTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  /** Debounce window + backdrop drop (same file can fire twice on some browsers). */
  const lastDropAt = useRef(0);

  const reset = useCallback(() => {
    setStep("pick");
    setBusy(false);
    setPreview(null);
    setPreviewPage(0);
    setCommitResult(null);
    setOptCreateUsers(true);
    setOptCreateTransactions(true);
    setOptForce(true);
    setCommitProgress(null);
    if (commitProgressTimer.current) {
      clearInterval(commitProgressTimer.current);
      commitProgressTimer.current = null;
    }
  }, []);

  useEffect(() => {
    if (visible) {
      importSession.current += 1;
      reset();
    }
  }, [visible, reset]);

  const handleClose = () => {
    if (busy && step === "committing") return;
    importSession.current += 1;
    reset();
    onClose();
  };

  const runPreview = useCallback(
    async (file: File | { uri: string; name: string; type?: string }) => {
      const sid = importSession.current;
      setBusy(true);
      try {
        const data = await previewBookingComImport(file);
        if (sid !== importSession.current) return;
        setPreview(data);
        setPreviewPage(0);
        setStep("preview");
      } catch (err) {
        if (sid !== importSession.current) return;
        Alert.alert(labelFor("errors.server_error", "Error"), getErrorMessage(err));
      } finally {
        if (sid === importSession.current) setBusy(false);
      }
    },
    [labelFor]
  );

  const queuePreviewFromWebDrop = useCallback(
    (file: File) => {
      const now = Date.now();
      if (now - lastDropAt.current < 400) return;
      lastDropAt.current = now;
      void runPreview(file);
    },
    [runPreview]
  );

  /**
   * Web: ``preventDefault`` on dragover/drop so the browser does not navigate, and handle drops
   * on ``window`` (fallback) plus the modal backdrop (see ``webBackdropImportHandlers``).
   */
  useLayoutEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined" || !visible) return;
    if (step !== "pick" && step !== "preview") return;

    const onDragEnter = (e: Event) => {
      const de = e as DragEvent;
      de.preventDefault();
      if (de.dataTransfer) de.dataTransfer.dropEffect = "copy";
    };
    const onDragOver = (e: Event) => {
      const de = e as DragEvent;
      de.preventDefault();
      if (de.dataTransfer) de.dataTransfer.dropEffect = "copy";
    };
    const onDrop = (e: Event) => {
      const de = e as DragEvent;
      de.preventDefault();
      de.stopPropagation();
      const f = de.dataTransfer?.files?.[0];
      if (f) queuePreviewFromWebDrop(f);
    };

    const opts: AddEventListenerOptions = { capture: true, passive: false };
    const targets: (Window | Document | HTMLElement)[] = [window];
    if (typeof document !== "undefined") {
      targets.push(document);
      if (document.documentElement) targets.push(document.documentElement);
      if (document.body) targets.push(document.body);
    }
    for (const t of targets) {
      t.addEventListener("dragenter", onDragEnter, opts);
      t.addEventListener("dragover", onDragOver, opts);
      t.addEventListener("drop", onDrop, opts);
    }
    return () => {
      for (const t of targets) {
        t.removeEventListener("dragenter", onDragEnter, opts);
        t.removeEventListener("dragover", onDragOver, opts);
        t.removeEventListener("drop", onDrop, opts);
      }
    };
  }, [visible, step, queuePreviewFromWebDrop]);

  useEffect(() => {
    if (step !== "committing" || !preview?.total_rows) {
      if (commitProgressTimer.current) {
        clearInterval(commitProgressTimer.current);
        commitProgressTimer.current = null;
      }
      return;
    }
    const total = Math.max(1, preview.total_rows);
    setCommitProgress({ current: 0, total });
    commitProgressTimer.current = setInterval(() => {
      setCommitProgress((p) => {
        if (!p) return p;
        const next = Math.min(p.current + 1, p.total - 1);
        return { ...p, current: next };
      });
    }, 350);
    return () => {
      if (commitProgressTimer.current) {
        clearInterval(commitProgressTimer.current);
        commitProgressTimer.current = null;
      }
    };
  }, [step, preview?.total_rows]);

  const previewRowsAll = preview?.preview_rows ?? [];
  const previewCols =
    preview?.preview_column_keys && preview.preview_column_keys.length > 0
      ? preview.preview_column_keys
      : previewRowsAll[0]
        ? Object.keys(previewRowsAll[0])
        : [];
  const previewPageCount = Math.max(1, Math.ceil(previewRowsAll.length / PREVIEW_PAGE_SIZE));
  const previewSlice = previewRowsAll.slice(
    previewPage * PREVIEW_PAGE_SIZE,
    (previewPage + 1) * PREVIEW_PAGE_SIZE
  );

  const pickFileNative = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        type: [
          "application/vnd.ms-excel",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "text/csv",
          "text/comma-separated-values",
          "application/csv",
        ],
        multiple: false,
      });
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      if (Platform.OS === "web" && a.file) {
        await runPreview(a.file);
        return;
      }
      await runPreview({
        uri: a.uri,
        name: a.name || "export.xls",
        type: a.mimeType || "application/octet-stream",
      });
    } catch (err) {
      Alert.alert(labelFor("errors.server_error", "Error"), getErrorMessage(err));
    }
  };

  const chooseFile = () => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      webFileInputRef.current?.click();
      return;
    }
    void pickFileNative();
  };

  const onConfirmImport = async () => {
    if (!preview?.preview_id) return;
    setStep("committing");
    setBusy(true);
    setCommitResult(null);
    setCommitProgress({ current: 0, total: Math.max(1, preview.total_rows) });
    try {
      const result = await commitBookingComImport(preview.preview_id, {
        create_users: optCreateUsers,
        create_transactions: optCreateTransactions,
        force: optForce,
      });
      setCommitProgress({ current: preview.total_rows, total: preview.total_rows });
      setCommitResult(result);
      setStep("done");
    } catch (err) {
      setCommitProgress(null);
      setStep("preview");
      Alert.alert(labelFor("errors.server_error", "Error"), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const downloadErrorReport = async () => {
    if (!commitResult) return;
    const name = `booking-com-import-errors-${Date.now()}.json`;
    await downloadAdminExport(JSON.stringify(commitResult, null, 2), name, "application/json");
  };

  const finishAndRefresh = async () => {
    try {
      await onImported();
    } finally {
      handleClose();
    }
  };

  const webFileInput =
    Platform.OS === "web"
      ? createElement("input", {
          key: "booking-com-import-file",
          type: "file",
          accept:
            ".xls,.xlsx,.csv,.xlsm,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/comma-separated-values",
          style: { display: "none", width: 0, height: 0, position: "absolute" } as const,
          ref: webFileInputRef,
          onChange: (ev: React.ChangeEvent<HTMLInputElement>) => {
            const f = ev.target.files?.[0];
            ev.target.value = "";
            if (f) void runPreview(f);
          },
        })
      : null;

  const title = labelFor("reservations.import_title", "Import reservations");
  const dropHint = labelFor(
    "reservations.import_drop_hint",
    "Drag & drop a Booking.com export (.xls, .xlsx, or .csv) onto this dialog (web), or use Choose file."
  );

  const webBackdropImportHandlers =
    Platform.OS === "web"
      ? {
          onDragEnter: (e: {
            preventDefault?: () => void;
            stopPropagation?: () => void;
            dataTransfer?: DataTransfer | null;
          }) => {
            e.preventDefault?.();
            e.stopPropagation?.();
            if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
          },
          onDragOver: (e: {
            preventDefault?: () => void;
            stopPropagation?: () => void;
            dataTransfer?: DataTransfer | null;
          }) => {
            e.preventDefault?.();
            e.stopPropagation?.();
            if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
          },
          onDrop: (e: {
            preventDefault?: () => void;
            stopPropagation?: () => void;
            dataTransfer?: DataTransfer | null;
            nativeEvent?: { dataTransfer?: DataTransfer | null };
          }) => {
            e.preventDefault?.();
            e.stopPropagation?.();
            if (step !== "pick" && step !== "preview") return;
            const f = webDragEventFiles(e);
            if (f) queuePreviewFromWebDrop(f);
          },
        }
      : {};

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop} {...webBackdropImportHandlers}>
        <View style={styles.card}>
          {webFileInput}
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={handleClose} hitSlop={10} disabled={busy && step === "committing"}>
              <MaterialCommunityIcons name="close" size={24} color={colors.gray700} />
            </Pressable>
          </View>

          {step === "pick" ? (
            <ScrollView contentContainerStyle={styles.body}>
              <View style={styles.dropZone} {...(Platform.OS === "web" ? webBackdropImportHandlers : {})}>
                <MaterialCommunityIcons name="tray-arrow-down" size={40} color={colors.primary} />
                <Text style={styles.dropText}>{dropHint}</Text>
              </View>
              <Button
                title={labelFor("reservations.import_choose_file", "Choose file")}
                onPress={chooseFile}
                disabled={busy}
              />
              {busy ? <ActivityIndicator style={{ marginTop: spacing[3] }} color={colors.primary} /> : null}
              <View style={styles.actions}>
                <Button title={labelFor("common.cancel", "Cancel")} variant="outline" onPress={handleClose} />
              </View>
            </ScrollView>
          ) : null}

          {step === "preview" || step === "committing" ? (
            <ScrollView contentContainerStyle={styles.body} horizontal={false}>
              <Text style={styles.meta}>
                {preview?.filename} · {preview?.total_rows ?? 0}{" "}
                {labelFor("reservations.import_rows", "rows")}
              </Text>
              <Text style={styles.summaryLine}>
                {labelFor("reservations.import_summary_est", "Estimated")}: ~{preview?.estimated_transactions ?? 0}{" "}
                {labelFor("reservations.import_summary_txn", "payment rows")}, ~{preview?.estimated_users ?? preview?.total_rows ?? 0}{" "}
                {labelFor("reservations.import_summary_users", "unique guest contacts")}, {preview?.total_rows ?? 0}{" "}
                {labelFor("reservations.import_summary_guest", "rows")}
              </Text>
              {preview && preview.total_rows > preview.preview_row_cap ? (
                <Text style={styles.warnBanner}>
                  {labelFor(
                    "reservations.import_preview_truncated",
                    `Preview shows at most ${preview.preview_row_cap} rows; the server still imports all ${preview.total_rows} on confirm.`
                  )}
                </Text>
              ) : null}
              {preview?.warnings?.length ? (
                <ScrollView style={styles.warnBox} nestedScrollEnabled>
                  {preview.warnings.map((w, i) => (
                    <Text key={`w-${i}`} style={styles.warnLine}>
                      {w}
                    </Text>
                  ))}
                </ScrollView>
              ) : null}

              <View style={styles.optionRow}>
                <Pressable
                  style={styles.optionPress}
                  onPress={() => setOptCreateUsers(!optCreateUsers)}
                  disabled={busy || step === "committing"}
                >
                  <MaterialCommunityIcons
                    name={optCreateUsers ? "checkbox-marked" : "checkbox-blank-outline"}
                    size={22}
                    color={colors.primary}
                  />
                  <Text style={styles.optionLabel}>
                    {labelFor("reservations.import_opt_users", "Create guest users")}
                  </Text>
                </Pressable>
              </View>
              <View style={styles.optionRow}>
                <Pressable
                  style={styles.optionPress}
                  onPress={() => setOptCreateTransactions(!optCreateTransactions)}
                  disabled={busy || step === "committing"}
                >
                  <MaterialCommunityIcons
                    name={optCreateTransactions ? "checkbox-marked" : "checkbox-blank-outline"}
                    size={22}
                    color={colors.primary}
                  />
                  <Text style={styles.optionLabel}>
                    {labelFor("reservations.import_opt_txn", "Create payment transaction rows")}
                  </Text>
                </Pressable>
              </View>
              <View style={styles.optionRow}>
                <Pressable
                  style={styles.optionPress}
                  onPress={() => setOptForce(!optForce)}
                  disabled={busy || step === "committing"}
                >
                  <MaterialCommunityIcons
                    name={optForce ? "checkbox-marked" : "checkbox-blank-outline"}
                    size={22}
                    color={colors.primary}
                  />
                  <Text style={styles.optionLabel}>
                    {labelFor("reservations.import_opt_force", "Update existing reservations (same Booking id)")}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.pageBar}>
                <Button
                  title={labelFor("common.previous", "Previous")}
                  variant="outline"
                  onPress={() => setPreviewPage((p) => Math.max(0, p - 1))}
                  disabled={busy || previewPage <= 0}
                />
                <Text style={styles.pageMeta}>
                  {labelFor("reservations.import_page", "Page")} {previewPage + 1}/{previewPageCount}
                </Text>
                <Button
                  title={labelFor("common.next", "Next")}
                  variant="outline"
                  onPress={() => setPreviewPage((p) => Math.min(previewPageCount - 1, p + 1))}
                  disabled={busy || previewPage >= previewPageCount - 1}
                />
              </View>

              <ScrollView horizontal nestedScrollEnabled style={styles.tableScroll}>
                <View>
                  <View style={[styles.tr, styles.trHead]}>
                    {previewCols.map((k) => (
                      <Text key={k} style={styles.thDyn}>
                        {labelFor(`reservations.import_col_${k}`, humanizeImportColumnKey(k))}
                      </Text>
                    ))}
                  </View>
                  {previewSlice.map((row: BookingComImportPreviewRow, idx: number) => (
                    <View key={`${row.reservation_id ?? idx}-${previewPage}-${idx}`} style={styles.tr}>
                      {previewCols.map((k) => (
                        <Text key={`${k}-${idx}`} style={styles.tdDyn}>
                          {row[k] ?? ""}
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>

              <View style={styles.actions}>
                <Button
                  title={labelFor("common.back", "Back")}
                  variant="outline"
                  onPress={() => {
                    setPreview(null);
                    setStep("pick");
                  }}
                  disabled={busy}
                />
                <Button
                  title={labelFor("reservations.import_confirm", "Confirm import")}
                  onPress={() => void onConfirmImport()}
                  disabled={busy || !preview?.total_rows}
                />
              </View>
              {step === "committing" ? (
                <View style={{ marginTop: spacing[3], alignItems: "center" }}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={styles.committingHint}>
                    {labelFor("reservations.import_committing", "Importing all rows…")}
                  </Text>
                  {commitProgress ? (
                    <Text style={styles.committingProgress}>
                      {labelFor("reservations.import_progress_rows", "Progress")}: {commitProgress.current}/
                      {commitProgress.total}{" "}
                      {labelFor("reservations.import_progress_hint", "(estimate until server finishes)")}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </ScrollView>
          ) : null}

          {step === "done" && commitResult ? (
            <ScrollView contentContainerStyle={styles.body} horizontal={false}>
              <Text style={styles.meta}>{labelFor("reservations.import_done_title", "Import finished")}</Text>
              <Text style={styles.summaryLine}>
                {labelFor("reservations.import_created", "Created")}: {commitResult.created} ·{" "}
                {labelFor("reservations.import_updated", "Updated")}: {commitResult.updated} ·{" "}
                {labelFor("reservations.import_skipped", "Skipped")}: {commitResult.skipped ?? 0} ·{" "}
                {labelFor("reservations.import_errors", "Errors")}: {commitResult.errors}
              </Text>
              <Text style={styles.summaryLine}>
                {labelFor("reservations.import_users_created", "Users created")}: {commitResult.users_created ?? 0} ·{" "}
                {labelFor("reservations.import_txn_created", "Transactions created")}:{" "}
                {commitResult.transactions_created ?? 0}
                {(commitResult.transactions_synced ?? 0) > 0
                  ? ` · ${labelFor("reservations.import_txn_synced", "Transactions updated")}: ${commitResult.transactions_synced}`
                  : ""}
                {(commitResult.transactions_deleted ?? 0) > 0
                  ? ` · ${labelFor("reservations.import_txn_deleted", "Ledger rows removed (canceled)")}: ${commitResult.transactions_deleted}`
                  : ""}
              </Text>
              {commitResult.error_messages?.length ? (
                <>
                  <Text style={styles.errTitle}>
                    {labelFor("reservations.import_error_list", "Row errors")}
                  </Text>
                  <ScrollView style={styles.errBox} nestedScrollEnabled>
                    {commitResult.error_messages.map((line, i) => (
                      <Text key={`e-${i}`} style={styles.errLine}>
                        {line}
                      </Text>
                    ))}
                  </ScrollView>
                </>
              ) : null}
              {commitResult.row_results?.length ? (
                <>
                  <Text style={styles.errTitle}>
                    {labelFor("reservations.import_row_results", "Per-row result")}
                  </Text>
                  <ScrollView style={styles.rowResultBox} nestedScrollEnabled>
                    {commitResult.row_results.map((r: BookingComImportRowResult) => (
                      <Text key={`rr-${r.row}`} style={styles.rowResultLine}>
                        {r.row}. {r.booking_com_id} — {r.status}
                        {r.reservation_id != null ? ` (#${r.reservation_id})` : ""}
                        {r.detail ? ` — ${r.detail}` : ""}
                      </Text>
                    ))}
                  </ScrollView>
                </>
              ) : null}
              <View style={styles.actions}>
                {commitResult.error_messages?.length || commitResult.row_results?.some((x) => x.status === "error") ? (
                  <Button
                    title={labelFor("reservations.import_download_report", "Download report")}
                    variant="outline"
                    onPress={() => void downloadErrorReport()}
                  />
                ) : null}
                <Button title={labelFor("common.close", "Close")} onPress={() => void finishAndRefresh()} />
              </View>
            </ScrollView>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: spacing[4] },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    maxWidth: 920,
    alignSelf: "center",
    width: "100%",
    maxHeight: "90%",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { ...typography.lg, fontWeight: "700", color: colors.gray900, flex: 1, paddingRight: spacing[2] },
  body: { padding: spacing[4], paddingBottom: spacing[6] },
  dropZone: {
    borderWidth: 2,
    borderColor: colors.border,
    borderStyle: "dashed",
    borderRadius: radius.lg,
    padding: spacing[6],
    alignItems: "center",
    marginBottom: spacing[4],
    backgroundColor: colors.gray50,
  },
  dropText: { ...typography.sm, color: colors.gray700, textAlign: "center", marginTop: spacing[2] },
  meta: { ...typography.sm, fontWeight: "600", color: colors.gray800, marginBottom: spacing[2] },
  summaryLine: { ...typography.xs, color: colors.gray700, marginBottom: spacing[2] },
  optionRow: { marginBottom: spacing[1] },
  optionPress: { flexDirection: "row", alignItems: "center", gap: spacing[2] },
  optionLabel: { ...typography.sm, color: colors.gray800, flex: 1 },
  pageBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing[2],
    flexWrap: "wrap",
    gap: spacing[2],
  },
  pageMeta: { ...typography.xs, color: colors.gray600 },
  committingHint: { ...typography.sm, color: colors.gray700, marginTop: spacing[2] },
  committingProgress: { ...typography.xs, color: colors.gray600, marginTop: spacing[1], textAlign: "center" },
  rowResultBox: { maxHeight: 400, marginBottom: spacing[3], padding: spacing[2], backgroundColor: colors.gray50, borderRadius: radius.md },
  rowResultLine: { ...typography.xs, color: colors.gray800, marginBottom: 4, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" },
  errTitle: { ...typography.sm, fontWeight: "700", color: colors.gray900, marginTop: spacing[2] },
  errBox: { maxHeight: 200, marginBottom: spacing[3], padding: spacing[2], backgroundColor: "#fef2f2", borderRadius: radius.md },
  errLine: { ...typography.xs, color: colors.error, marginBottom: 4 },
  warnBanner: { ...typography.xs, color: colors.warning, marginBottom: spacing[2] },
  warnBox: { maxHeight: 100, marginBottom: spacing[2], padding: spacing[2], backgroundColor: "#fffbeb", borderRadius: radius.md },
  warnLine: { ...typography.xs, color: colors.gray800, marginBottom: 2 },
  tableScroll: { marginBottom: spacing[4], maxHeight: 320 },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border },
  trHead: { backgroundColor: colors.gray100 },
  th: {
    width: 88,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[1],
    ...typography.xs,
    fontWeight: "700",
    color: colors.gray800,
  },
  thWideCol: { width: 160 },
  thDyn: {
    minWidth: 96,
    maxWidth: 220,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[1],
    ...typography.xs,
    fontWeight: "700",
    color: colors.gray800,
  },
  td: {
    width: 88,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[1],
    ...typography.xs,
    color: colors.gray900,
  },
  tdWide: {
    width: 160,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[1],
    ...typography.xs,
    color: colors.gray900,
  },
  tdDyn: {
    minWidth: 96,
    maxWidth: 220,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[1],
    ...typography.xs,
    color: colors.gray900,
  },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing[2], flexWrap: "wrap" },
});
