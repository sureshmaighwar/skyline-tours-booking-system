/**
 * Admin door lock detail: CardLock + Stayline info, actions, access logs.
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
  Platform,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button, ConfirmDialog, MessageDialog } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors, radius, shadows, spacing, typography } from "@/components/ui/theme";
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

const DETAIL_REFRESH_MS = 25_000;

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

  const goToDoorLocksList = useCallback(() => {
    router.replace("/(admin)/door-locks");
  }, [router]);

  const logs = logsData?.results ?? [];
  const offline = lock?.status === "offline" || lock?.status === "error";

  const goRoomsForRoom = useCallback(() => {
    const num = lock?.room?.number ?? lock?.room_number;
    if (!num) return;
    router.push(`/(admin)/rooms?prefill_room=${encodeURIComponent(String(num))}` as any);
  }, [router, lock?.room?.number, lock?.room_number]);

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
        <Button title={t("common.back")} onPress={goToDoorLocksList} variant="outline" className="mt-4" />
      </View>
    );
  }

  if (!authHydrated) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!token) {
    return (
      <View style={styles.centered}>
        <Text style={styles.err}>{t("admin.door_locks.sign_in_hint", { defaultValue: "Sign in to load door locks." })}</Text>
        <Button title={t("common.back")} onPress={goToDoorLocksList} variant="outline" className="mt-4" />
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
        <Button title={t("common.back")} onPress={goToDoorLocksList} variant="outline" className="mt-4" />
      </View>
    );
  }

  if (isLoading || !lock) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const detail = lock as AdminDoorLockDetail;
  const roomNum = detail.room?.number ?? detail.room_number ?? "—";
  const connOk = detail.status === "online";

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <View style={styles.maxInner}>
        <Pressable onPress={goToDoorLocksList} style={[styles.backRow, isRTL && styles.rowReverse]}>
          <MaterialCommunityIcons name={isRTL ? "chevron-right" : "chevron-left"} size={24} color={colors.primary} />
          <Text style={styles.backText}>{t("common.back")}</Text>
        </Pressable>

        <FadeInViewDelayed delayMs={40}>
          <View style={styles.hero}>
            <View style={[styles.heroTop, isRTL && styles.rowReverse]}>
              <View style={styles.heroIconWrap}>
                <MaterialCommunityIcons name="door-sliding" size={32} color={colors.white} />
              </View>
              <View style={styles.heroTextCol}>
                <Text style={styles.heroEyebrow}>{t("admin.door_locks.title")}</Text>
                <Text style={styles.heroTitle}>
                  {t("ui.room")} {roomNum}
                  {detail.room?.type ? (
                    <Text style={styles.heroType}> · {detail.room.type}</Text>
                  ) : detail.mdb_room_type ? (
                    <Text style={styles.heroType}> · {detail.mdb_room_type}</Text>
                  ) : null}
                </Text>
                <View style={[styles.heroBadges, isRTL && styles.rowReverse]}>
                  <View style={[styles.badge, connOk ? styles.badgeOk : styles.badgeErr]}>
                    <Text style={[styles.badgeTxt, connOk ? styles.badgeTxtOk : styles.badgeTxtErr]}>
                      {detail.status === "online"
                        ? t("admin.door_locks.online")
                        : detail.status === "offline"
                          ? t("admin.door_locks.offline")
                          : t("admin.door_locks.status_error", { defaultValue: "Error" })}
                    </Text>
                  </View>
                  {detail.room_status_mdb ? (
                    <View style={styles.badgeMuted}>
                      <Text style={styles.badgeMutedTxt} numberOfLines={1}>
                        {detail.room_status_mdb}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>
            {detail.room?.id ? (
              <Pressable
                onPress={goRoomsForRoom}
                style={({ pressed }) => [styles.linkRooms, pressed && { opacity: 0.88 }]}
              >
                <MaterialCommunityIcons name="bed-king-outline" size={20} color={colors.primary} />
                <Text style={styles.linkRoomsTxt}>
                  {t("admin.door_locks.open_room_in_rooms", { defaultValue: "Open this room in Rooms" })}
                </Text>
                <MaterialCommunityIcons name="open-in-new" size={18} color={colors.primary} />
              </Pressable>
            ) : null}
          </View>
        </FadeInViewDelayed>

        <FadeInViewDelayed delayMs={90}>
          <Text style={styles.sectionLabel}>{t("admin.door_locks.section_cardlock", { defaultValue: "CardLock (MDB)" })}</Text>
          <View style={styles.panel}>
            <InfoRow icon="identifier" label={t("admin.door_locks.serial_number")} value={detail.lock_serial_number} />
            <InfoRow
              icon="floor-plan"
              label={t("admin.door_locks.mdb_room_state", { defaultValue: "PMS room state" })}
              value={detail.room_status_mdb || "—"}
            />
            <InfoRow
              icon="key-variant"
              label={t("admin.door_locks.mdb_room_type_label", { defaultValue: "Lock room type" })}
              value={detail.mdb_room_type || "—"}
            />
            <InfoRow
              icon="numeric"
              label={t("admin.door_locks.mdb_card_count_label", { defaultValue: "Cards issued (lock)" })}
              value={detail.mdb_card_count != null ? String(detail.mdb_card_count) : "—"}
            />
            <InfoRow
              icon="account-heart-outline"
              label={t("admin.door_locks.mdb_card_holder", { defaultValue: "Card guest / holder" })}
              value={detail.card_holder || "—"}
            />
            <InfoRow
              icon="shield-check-outline"
              label={t("admin.door_locks.mdb_card_state", { defaultValue: "Card state" })}
              value={detail.mdb_card_status || "—"}
            />
            <InfoRow icon="credit-card-outline" label={t("admin.door_locks.card_id")} value={detail.card_id} mono />
          </View>
        </FadeInViewDelayed>

        <FadeInViewDelayed delayMs={130}>
          <Text style={styles.sectionLabel}>{t("admin.door_locks.section_stayline", { defaultValue: "Stayline lock" })}</Text>
          <View style={styles.panel}>
            <InfoRow icon="cog-outline" label={t("admin.door_locks.firmware")} value={detail.firmware_version || "—"} />
            <InfoRow
              icon="battery-medium"
              label={t("admin.door_locks.battery_level")}
              value={
                detail.battery_level != null && !Number.isNaN(Number(detail.battery_level))
                  ? `${detail.battery_level}%`
                  : "—"
              }
            />
            <InfoRow icon="clock-outline" label={t("admin.door_locks.last_accessed")} value={formatDt(detail.last_accessed)} />
            <InfoRow
              icon="wifi"
              label={t("admin.door_locks.status_label", { defaultValue: "Connection" })}
              value={detail.status}
            />
            <InfoRow icon="key-outline" label={t("admin.door_locks.access_code")} value={detail.access_code} mono />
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
        <View style={styles.logsPanel}>
          {logs.length === 0 ? (
            <Text style={styles.emptyLogs}>{t("admin.door_locks.no_logs", { defaultValue: "No logs yet." })}</Text>
          ) : (
            logs.map((item) => <View key={item.id}>{renderLog({ item })}</View>)
          )}
        </View>
      </View>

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

function InfoRow({
  icon,
  label,
  value,
  mono,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>
        <MaterialCommunityIcons name={icon} size={20} color={colors.gray600} />
      </View>
      <View style={styles.infoTextCol}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={[styles.infoValue, mono && styles.infoMono]} selectable>
          {value}
        </Text>
      </View>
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
  screen: { flex: 1, backgroundColor: colors.gray100 },
  scrollContent: { paddingBottom: spacing[10], paddingHorizontal: spacing[4], paddingTop: spacing[2] },
  maxInner: { maxWidth: 720, width: "100%", alignSelf: "center" },
  backRow: { flexDirection: "row", alignItems: "center", paddingVertical: spacing[3], gap: 4 },
  backText: { ...typography.sm, fontWeight: "700", color: colors.primary },
  rowReverse: { flexDirection: "row-reverse" },
  hero: {
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing[4],
    overflow: "hidden",
    ...shadows.md,
  },
  heroTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing[3], padding: spacing[4] },
  heroIconWrap: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  heroTextCol: { flex: 1, minWidth: 0 },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.gray500,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  heroTitle: { ...typography.xl, fontWeight: "800", color: colors.gray900, marginTop: 4 },
  heroType: { fontWeight: "600", color: colors.gray600 },
  heroBadges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: spacing[3] },
  badge: { paddingHorizontal: spacing[3], paddingVertical: 6, borderRadius: radius.full },
  badgeOk: { backgroundColor: "#d1fae5" },
  badgeErr: { backgroundColor: "#fee2e2" },
  badgeTxt: { fontSize: 12, fontWeight: "800" },
  badgeTxtOk: { color: "#065f46" },
  badgeTxtErr: { color: "#991b1b" },
  badgeMuted: { paddingHorizontal: spacing[3], paddingVertical: 6, borderRadius: radius.full, backgroundColor: colors.gray100, maxWidth: "100%" },
  badgeMutedTxt: { fontSize: 12, fontWeight: "700", color: colors.gray700 },
  linkRooms: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.gray50,
  },
  linkRoomsTxt: { flex: 1, ...typography.sm, fontWeight: "700", color: colors.primary },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.gray500,
    textTransform: "uppercase",
    letterSpacing: 0.7,
    marginBottom: spacing[2],
    marginTop: spacing[1],
  },
  panel: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing[2],
    marginBottom: spacing[4],
    ...shadows.sm,
  },
  infoRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing[3], paddingVertical: spacing[3], paddingHorizontal: spacing[2] },
  infoIcon: { width: 36, alignItems: "center", paddingTop: 2 },
  infoTextCol: { flex: 1, minWidth: 0 },
  infoLabel: { ...typography.xs, fontWeight: "700", color: colors.gray500, textTransform: "uppercase", letterSpacing: 0.3 },
  infoValue: { ...typography.sm, fontWeight: "600", color: colors.gray900, marginTop: 4, lineHeight: 22 },
  infoMono: { fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }) },
  actions: { marginBottom: spacing[5], gap: 0 },
  sectionTitle: { ...typography.lg, fontWeight: "800", color: colors.primaryDark, marginBottom: spacing[2] },
  logsPanel: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing[3],
    ...shadows.sm,
  },
  logRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: spacing[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  logBody: { flex: 1 },
  logTime: { fontSize: 13, fontWeight: "700", color: colors.gray900 },
  logMeta: { fontSize: 12, color: colors.gray600, marginTop: 2, textTransform: "capitalize" },
  logErr: { fontSize: 12, color: colors.error, marginTop: 4 },
  emptyLogs: { color: colors.gray400, ...typography.sm, paddingVertical: spacing[4], textAlign: "center" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", padding: spacing[6] },
  err: { textAlign: "center", color: colors.gray600 },
});
