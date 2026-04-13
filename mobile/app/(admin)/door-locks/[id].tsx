/**
 * Admin door lock detail: info, unlock/lock, generate code, access logs.
 */
import React, { useCallback, useState } from "react";

import {
  View,
  Text,
  ScrollView,
  Pressable,
  RefreshControl,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button, ConfirmDialog, MessageDialog } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors } from "@/components/ui/theme";
import axios from "axios";

import {
  adminDoorLockGenerateCode,
  adminDoorLockLock,
  adminDoorLockUnlock,
  getAdminDoorLockAccessLogs,
  getAdminDoorLockById,
  type AdminAccessLog,
  type AdminDoorLockDetail,
} from "@/services/door-locks.service";
import { useAuthStoreHydrated } from "@/hooks/useAuthStoreHydrated";
import { useAuthStore } from "@/store/authStore";

const DETAIL_REFRESH_MS = 28_000;

export default function AdminDoorLockDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const lockId = parseInt(String(id), 10);
  const { t } = useTranslation();
  const router = useRouter();
  const isRTL = I18nManager.isRTL;
  const queryClient = useQueryClient();

  const [unlockConfirm, setUnlockConfirm] = useState(false);
  const [toast, setToast] = useState<{ message: string; variant: "success" | "error" | "info" } | null>(null);
  const [codeDialog, setCodeDialog] = useState<string | null>(null);

  const validId = Number.isFinite(lockId) && lockId > 0;
  const authHydrated = useAuthStoreHydrated();
  const token = useAuthStore((s) => s.token);
  const queriesEnabled = authHydrated && !!token && validId;

  const {
    data: lock,
    isLoading,
    isRefetching,
    refetch,
    error,
  } = useQuery({
    queryKey: ["admin-door-lock", lockId],
    queryFn: () => getAdminDoorLockById(lockId),
    enabled: queriesEnabled,
    refetchInterval: DETAIL_REFRESH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const { data: logsData, refetch: refetchLogs } = useQuery({
    queryKey: ["admin-door-lock-logs", lockId],
    queryFn: () => getAdminDoorLockAccessLogs(lockId, 1, 30),
    enabled: queriesEnabled && !!lock,
    refetchInterval: DETAIL_REFRESH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const unlockMut = useMutation({
    mutationFn: () => adminDoorLockUnlock(lockId, t("admin.door_locks.admin_action", { defaultValue: "Admin panel" })),
    onSuccess: (res) => {
      if (res.success) {
        setToast({ message: t("admin.door_locks.unlock_success"), variant: "success" });
        void queryClient.invalidateQueries({ queryKey: ["admin-door-lock", lockId] });
        void queryClient.invalidateQueries({ queryKey: ["admin-door-lock-logs", lockId] });
        void queryClient.invalidateQueries({ queryKey: ["admin-door-locks"] });
      } else {
        setToast({ message: res.message ?? t("admin.door_locks.unlock_failed"), variant: "error" });
      }
    },
    onError: () => setToast({ message: t("admin.door_locks.unlock_failed"), variant: "error" }),
  });

  const lockMut = useMutation({
    mutationFn: () => adminDoorLockLock(lockId),
    onSuccess: (res) => {
      if (res.success) {
        setToast({ message: t("admin.door_locks.lock_success"), variant: "success" });
        void queryClient.invalidateQueries({ queryKey: ["admin-door-lock", lockId] });
        void queryClient.invalidateQueries({ queryKey: ["admin-door-lock-logs", lockId] });
      } else {
        setToast({ message: res.message ?? t("admin.door_locks.lock_failed"), variant: "error" });
      }
    },
    onError: () => setToast({ message: t("admin.door_locks.lock_failed"), variant: "error" }),
  });

  const codeMut = useMutation({
    mutationFn: () => adminDoorLockGenerateCode(lockId, 60),
    onSuccess: (res) => {
      if (res.success && res.data?.code) {
        setCodeDialog(res.data.code);
        void queryClient.invalidateQueries({ queryKey: ["admin-door-lock-logs", lockId] });
      } else {
        setToast({ message: res.message ?? t("errors.server_error"), variant: "error" });
      }
    },
    onError: () => setToast({ message: t("errors.server_error"), variant: "error" }),
  });

  const onRefresh = useCallback(() => {
    void refetch();
    void refetchLogs();
  }, [refetch, refetchLogs]);

  const logs = logsData?.results ?? [];
  const offline = lock?.status === "offline" || lock?.status === "error";

  const renderLog = useCallback(
    ({ item }: { item: AdminAccessLog }) => (
      <View style={[styles.logRow, isRTL && styles.rowReverse]}>
        <MaterialCommunityIcons
          name={item.success ? "check-circle" : "close-circle"}
          size={20}
          color={item.success ? colors.success : colors.error}
        />
        <View style={styles.logBody}>
          <Text style={styles.logTime}>{new Date(item.access_time).toLocaleString()}</Text>
          <Text style={styles.logMeta}>
            {item.access_method} · {item.user?.name ?? "—"}
          </Text>
          {item.error_message ? <Text style={styles.logErr}>{item.error_message}</Text> : null}
        </View>
      </View>
    ),
    [isRTL]
  );

  if (!validId) {
    return (
      <View style={styles.centered}>
        <Text style={styles.err}>{t("errors.not_found")}</Text>
        <Button title={t("common.back")} onPress={() => router.back()} variant="outline" className="mt-4" />
      </View>
    );
  }

  if (!authHydrated) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#1e40af" />
      </View>
    );
  }

  if (!token) {
    return (
      <View style={styles.centered}>
        <Text style={styles.err}>{t("admin.door_locks.sign_in_hint", { defaultValue: "Sign in to load door locks." })}</Text>
        <Button title={t("common.back")} onPress={() => router.back()} variant="outline" className="mt-4" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.err}>
          {axios.isAxiosError(error) && error.response?.status === 401
            ? t("admin.door_locks.session_expired", { defaultValue: "Session expired. Sign in again." })
            : axios.isAxiosError(error) && error.response?.status === 403
              ? t("admin.door_locks.forbidden")
              : t("errors.network_error")}
        </Text>
        <Button title={t("common.back")} onPress={() => router.back()} variant="outline" className="mt-4" />
      </View>
    );
  }

  if (isLoading || !lock) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#1e40af" />
      </View>
    );
  }

  const detail = lock as AdminDoorLockDetail;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={onRefresh} tintColor="#1e40af" />}
    >
      <Pressable onPress={() => router.back()} style={[styles.backRow, isRTL && styles.rowReverse]}>
        <MaterialCommunityIcons name={isRTL ? "chevron-right" : "chevron-left"} size={24} color="#1e40af" />
        <Text style={styles.backText}>{t("common.back")}</Text>
      </Pressable>

      <FadeInViewDelayed delayMs={60}>
        <View style={styles.card}>
          <Text style={styles.title}>
            {t("ui.room")} {detail.room?.number ?? detail.room_number ?? "—"}
            {detail.room?.type ? ` · ${detail.room.type}` : ""}
          </Text>
          <Row label={t("admin.door_locks.serial_number")} value={detail.lock_serial_number} />
          <Row label={t("admin.door_locks.firmware")} value={detail.firmware_version || "—"} />
          <Row
            label={t("admin.door_locks.battery_level")}
            value={detail.battery_level != null ? `${detail.battery_level}%` : "—"}
          />
          <Row label={t("admin.door_locks.last_accessed")} value={formatDt(detail.last_accessed)} />
          <Row label={t("admin.door_locks.status_label", { defaultValue: "Connection" })} value={detail.status} />
          <Row label={t("admin.door_locks.card_id")} value={detail.card_id} />
          <Row label={t("admin.door_locks.access_code")} value={detail.access_code} />
        </View>
      </FadeInViewDelayed>

      <View style={styles.actions}>
        <Button
          title={t("admin.door_locks.unlock")}
          onPress={() => setUnlockConfirm(true)}
          variant="primary"
          isLoading={unlockMut.isPending}
          disabled={offline || unlockMut.isPending}
          className="mb-3"
        />
        <Button
          title={t("admin.door_locks.lock")}
          onPress={() => lockMut.mutate()}
          variant="outline"
          isLoading={lockMut.isPending}
          disabled={offline || lockMut.isPending}
          className="mb-3"
        />
        <Button
          title={t("admin.door_locks.generate_code")}
          onPress={() => codeMut.mutate()}
          variant="secondary"
          isLoading={codeMut.isPending}
          disabled={codeMut.isPending}
        />
      </View>

      <Text style={styles.sectionTitle}>{t("admin.door_locks.access_logs")}</Text>
      {logs.length === 0 ? (
        <Text style={styles.emptyLogs}>{t("admin.door_locks.no_logs", { defaultValue: "No logs yet." })}</Text>
      ) : (
        logs.map((item) => <View key={item.id}>{renderLog({ item })}</View>)
      )}

      <ConfirmDialog
        visible={unlockConfirm}
        title={t("admin.door_locks.unlock")}
        message={t("admin.door_locks.unlock_confirm")}
        confirmLabel={t("common.confirm")}
        cancelLabel={t("common.cancel")}
        variant="primary"
        onConfirm={() => {
          setUnlockConfirm(false);
          unlockMut.mutate();
        }}
        onCancel={() => setUnlockConfirm(false)}
      />

      <MessageDialog
        visible={!!toast}
        title={toast?.variant === "error" ? t("common.error") : t("common.success")}
        message={toast?.message ?? ""}
        variant={toast?.variant === "error" ? "error" : "success"}
        onDismiss={() => setToast(null)}
      />

      <MessageDialog
        visible={!!codeDialog}
        title={t("admin.door_locks.generate_code")}
        message={codeDialog ? `${t("admin.door_locks.temp_code", { defaultValue: "Code" })}: ${codeDialog}` : ""}
        variant="info"
        onDismiss={() => setCodeDialog(null)}
      />
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function formatDt(iso: string | null | undefined) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f9fafb" },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 40 },
  backRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12, gap: 4 },
  backText: { fontSize: 16, fontWeight: "600", color: "#1e40af" },
  rowReverse: { flexDirection: "row-reverse" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    marginBottom: 16,
  },
  title: { fontSize: 18, fontWeight: "800", color: "#0f172a", marginBottom: 12 },
  row: { marginBottom: 8 },
  rowLabel: { fontSize: 12, fontWeight: "600", color: "#64748b" },
  rowValue: { fontSize: 15, fontWeight: "600", color: "#111827", marginTop: 2 },
  actions: { marginBottom: 20 },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: "#1e3a8a", marginBottom: 10 },
  logRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  logBody: { flex: 1 },
  logTime: { fontSize: 13, fontWeight: "700", color: "#0f172a" },
  logMeta: { fontSize: 12, color: "#64748b", marginTop: 2, textTransform: "capitalize" },
  logErr: { fontSize: 12, color: colors.error, marginTop: 4 },
  emptyLogs: { color: "#94a3b8", fontSize: 14, paddingVertical: 16 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  err: { textAlign: "center", color: colors.gray600 },
});
