/**
 * Full-screen modal with sanitized request/response debug info for a failed API call.
 */
import React, { useCallback, useState } from "react";

import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Platform,
  Share,
  ActivityIndicator,
} from "react-native";

import { Modal, Button } from "@/components/ui";
import type { IncidentDetailPayload } from "@/store/incidentStore";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

async function copyOrShareText(text: string, label: string): Promise<void> {
  try {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    await Share.share({ message: text, title: label });
  } catch {
    /* ignore */
  }
}

export type ErrorDetailsModalProps = {
  visible: boolean;
  onClose: () => void;
  payload: IncidentDetailPayload | null;
};

export function ErrorDetailsModal({ visible, onClose, payload }: ErrorDetailsModalProps) {
  const [busy, setBusy] = useState<"copy" | "export" | null>(null);

  const jsonExport = useCallback(() => {
    if (!payload) return "";
    return JSON.stringify(payload, null, 2);
  }, [payload]);

  const onCopy = useCallback(async () => {
    if (!payload) return;
    setBusy("copy");
    try {
      await copyOrShareText(jsonExport(), "Error details");
    } finally {
      setBusy(null);
    }
  }, [payload, jsonExport]);

  const onExport = useCallback(async () => {
    if (!payload) return;
    setBusy("export");
    try {
      await copyOrShareText(jsonExport(), "Error export");
    } finally {
      setBusy(null);
    }
  }, [payload, jsonExport]);

  return (
    <Modal visible={visible} onClose={onClose} title="Error details">
      {!payload ? (
        <Text style={styles.muted}>No details available.</Text>
      ) : (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <Row label="Endpoint URL" value={payload.url} />
          <Row label="Method" value={payload.method} />
          <Row label="Status" value={payload.status != null ? String(payload.status) : "—"} />
          <Row label="Timestamp" value={payload.timestamp} />
          <Row label="User agent" value={payload.userAgent} />
          <Text style={styles.blockLabel}>Response body</Text>
          <Text selectable style={styles.block}>
            {payload.responseBody || "—"}
          </Text>
          <Text style={styles.blockLabel}>Request headers (sanitized)</Text>
          <Text selectable style={styles.block}>
            {Object.keys(payload.requestHeaders).length
              ? JSON.stringify(payload.requestHeaders, null, 2)
              : "—"}
          </Text>
          <View style={styles.actions}>
            <Button
              title={busy === "copy" ? "Working…" : "Copy JSON"}
              variant="outline"
              onPress={onCopy}
              disabled={!!busy}
            />
            <Button
              title={busy === "export" ? "Working…" : "Export JSON"}
              variant="outline"
              onPress={onExport}
              disabled={!!busy}
            />
          </View>
          {busy ? <ActivityIndicator color="#38bdf8" style={{ marginTop: 12 }} /> : null}
          <Pressable onPress={onClose} style={styles.closePad}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </ScrollView>
      )}
    </Modal>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text selectable style={styles.rowValue}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: Platform.OS === "web" ? 520 : 480 },
  scrollContent: { paddingBottom: 24 },
  muted: { color: "#64748b", fontSize: 14 },
  row: { marginBottom: 12 },
  rowLabel: { color: "#64748b", fontSize: 11, fontWeight: "700", textTransform: "uppercase", marginBottom: 4 },
  rowValue: { color: "#e2e8f0", fontSize: 13, fontFamily: mono },
  blockLabel: { color: "#94a3b8", fontSize: 12, fontWeight: "700", marginTop: 8, marginBottom: 6 },
  block: {
    backgroundColor: "rgba(15,23,42,0.9)",
    borderRadius: 12,
    padding: 12,
    fontSize: 11,
    fontFamily: mono,
    color: "#cbd5e1",
    borderWidth: 1,
    borderColor: "rgba(51,65,85,0.8)",
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 16 },
  closePad: { marginTop: 20, alignItems: "center" },
  closeText: { color: "#38bdf8", fontWeight: "700", fontSize: 15 },
});
