/**
 * System Health / Monitoring: status cards, error logs, metrics, alerts.
 * Admin can see system issues at a glance; refresh and auto-refresh every 30s.
 */
import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  RefreshControl,
  ActivityIndicator,
  StyleSheet,
  I18nManager,
  Alert,
  Platform,
} from "react-native";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  getSystemHealth,
  getSystemHealthLogs,
  getSystemHealthMetrics,
  getSystemHealthAlerts,
  acknowledgeSystemHealthAlert,
  resolveSystemHealthAlert,
  exportSystemHealthLogs,
  clearSystemHealthLogs,
  type SystemHealthLog,
  type SystemHealthAlert,
} from "@/services/admin.service";
import { colors } from "@/components/ui/theme";
import { adminStyles } from "@/styles/adminStyles";
import { Button, Modal, SearchBar } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";

const SEVERITIES = ["critical", "error", "warning", "info"] as const;
const AUTO_REFRESH_MS = 30000;

function StatusCard({
  title,
  online,
  items,
  icon,
}: {
  title: string;
  online: boolean;
  items: { label: string; value: string | number | null }[];
  icon: string;
}) {
  const statusColor = online ? colors.success : colors.error;
  const isRTL = I18nManager.isRTL;
  return (
    <View style={[adminStyles.statCard, { minWidth: "47%", maxWidth: "47%" }]}>
      <View style={[styles.statusHeader, isRTL && styles.statusHeaderRTL]}>
        <MaterialCommunityIcons name={icon as any} size={22} color={statusColor} />
        <Text style={[adminStyles.filterChipText, { color: colors.gray900, marginHorizontal: 8 }]} numberOfLines={1}>{title}</Text>
        <View style={[styles.dot, { backgroundColor: statusColor }]} />
      </View>
      {items.map((item, i) => (
        <Text key={i} style={adminStyles.statLabel}>{item.label}: {item.value ?? "—"}</Text>
      ))}
    </View>
  );
}

export default function SystemHealthScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? "row-reverse" as const : "row";

  const [autoRefresh, setAutoRefresh] = useState(false);
  const [logPage, setLogPage] = useState(1);
  const [logSeverity, setLogSeverity] = useState<string | undefined>();
  const [logSearch, setLogSearch] = useState("");
  const [selectedLog, setSelectedLog] = useState<SystemHealthLog | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const { data: status, isLoading: statusLoading, refetch: refetchStatus } = useQuery({
    queryKey: ["admin", "system-health"],
    queryFn: getSystemHealth,
    refetchInterval: autoRefresh ? AUTO_REFRESH_MS : false,
  });

  const { data: logsData, isLoading: logsLoading, refetch: refetchLogs } = useQuery({
    queryKey: ["admin", "system-health-logs", logPage, logSeverity, logSearch],
    queryFn: () => getSystemHealthLogs({ page: logPage, page_size: 20, severity: logSeverity, search: logSearch || undefined }),
  });

  const { data: metrics, isLoading: metricsLoading } = useQuery({
    queryKey: ["admin", "system-health-metrics"],
    queryFn: getSystemHealthMetrics,
  });

  const { data: alertsData, refetch: refetchAlerts } = useQuery({
    queryKey: ["admin", "system-health-alerts"],
    queryFn: getSystemHealthAlerts,
  });

  const acknowledgeMutation = useMutation({
    mutationFn: acknowledgeSystemHealthAlert,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "system-health-alerts"] }),
  });
  const resolveMutation = useMutation({
    mutationFn: resolveSystemHealthAlert,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "system-health-alerts"] }),
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refetchStatus(), refetchLogs(), refetchAlerts()]);
    setRefreshing(false);
  }, [refetchStatus, refetchLogs, refetchAlerts]);

  const handleExportLogs = useCallback(async () => {
    try {
      const blob = await exportSystemHealthLogs(logSeverity);
      if (blob && typeof blob !== "string" && Platform.OS === "web") {
        const url = URL.createObjectURL(blob as Blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "system_health_logs.csv";
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (_) {}
  }, [logSeverity]);

  const handleClearLogs = useCallback(() => {
    Alert.alert(
      t("system_health.clear_logs_confirm", { defaultValue: "Clear all logs?" }),
      t("system_health.clear_logs_message", { defaultValue: "This cannot be undone." }),
      [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("common.delete"), style: "destructive", onPress: async () => {
          await clearSystemHealthLogs();
          queryClient.invalidateQueries({ queryKey: ["admin", "system-health-logs"] });
        }},
      ]
    );
  }, [t, queryClient]);

  const logs = logsData?.results ?? [];
  const alerts = alertsData?.results ?? [];

  if (statusLoading && !status) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const db = status?.database ?? { online: false, latency_ms: null, last_backup: null, storage_used_mb: null };
  const api = status?.api ?? { online: true, response_time_avg_ms: 0, requests_per_minute: null, error_rate_percent: 0 };
  const redis = status?.redis ?? { online: false, memory_used_mb: null, connected_clients: null };
  const locks = status?.door_locks ?? { total: 0, online: 0, offline: 0, battery_alerts: 0 };
  const email = status?.email_service ?? { configured: false, last_sent_at: null, failed_24h: 0 };
  const payment = status?.payment_gateway ?? { configured: false, last_transaction_at: null, failed_24h: 0 };

  return (
    <ScrollView
      style={adminStyles.screen}
      contentContainerStyle={adminStyles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
    >
      <View style={[styles.toolbar, { flexDirection: rowDir }]}>
        <Pressable onPress={() => setAutoRefresh(!autoRefresh)} style={[adminStyles.filterChip, autoRefresh ? adminStyles.filterChipActive : adminStyles.filterChipInactive]}>
          <Text style={[adminStyles.filterChipText, autoRefresh ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive]}>
            {autoRefresh ? t("system_health.auto_refresh_on", { defaultValue: "Auto-refresh ON" }) : t("system_health.auto_refresh_off", { defaultValue: "Auto-refresh OFF" })}
          </Text>
        </Pressable>
        <Button title={t("common.retry")} variant="outline" size="sm" onPress={onRefresh} />
      </View>
      <Text style={[adminStyles.sectionTitle, { marginTop: 0 }]}>{t("system_health.status", { defaultValue: "System Status" })}</Text>
      <Text style={adminStyles.statLabel}>{t("system_health.last_check", { defaultValue: "Last check" })}: {status?.last_check_at ?? "—"}</Text>
      <View style={[styles.cardRow, { flexDirection: rowDir }]}>
        <StatusCard
          title={t("system_health.database", { defaultValue: "Database" })}
          online={db.online}
          icon="database"
          items={[
            { label: t("system_health.latency_ms", { defaultValue: "Latency (ms)" }), value: db.latency_ms },
            { label: t("system_health.last_backup", { defaultValue: "Last backup" }), value: db.last_backup ?? "—" },
          ]}
        />
        <StatusCard
          title={t("system_health.api", { defaultValue: "API" })}
          online={api.online}
          icon="api"
          items={[
            { label: t("system_health.avg_response_ms", { defaultValue: "Avg response (ms)" }), value: api.response_time_avg_ms },
            { label: t("system_health.error_rate", { defaultValue: "Error rate %" }), value: api.error_rate_percent },
          ]}
        />
      </View>
      <View style={[styles.cardRow, { flexDirection: rowDir }]}>
        <StatusCard
          title={t("system_health.redis", { defaultValue: "Redis" })}
          online={redis.online}
          icon="server"
          items={[
            { label: t("system_health.memory_mb", { defaultValue: "Memory (MB)" }), value: redis.memory_used_mb },
            { label: t("system_health.clients", { defaultValue: "Clients" }), value: redis.connected_clients },
          ]}
        />
        <StatusCard
          title={t("system_health.door_locks", { defaultValue: "Door Locks" })}
          online={locks.offline === 0 && locks.total > 0}
          icon="lock"
          items={[
            { label: t("system_health.total", { defaultValue: "Total" }), value: locks.total },
            { label: t("system_health.online", { defaultValue: "Online" }), value: locks.online },
            { label: t("system_health.offline", { defaultValue: "Offline" }), value: locks.offline },
            { label: t("system_health.battery_alerts", { defaultValue: "Battery alerts" }), value: locks.battery_alerts },
          ]}
        />
      </View>
      <View style={[styles.cardRow, { flexDirection: rowDir }]}>
        <StatusCard
          title={t("system_health.email", { defaultValue: "Email" })}
          online={email.configured}
          icon="email"
          items={[
            { label: t("system_health.configured", { defaultValue: "Configured" }), value: email.configured ? t("common.yes", { defaultValue: "Yes" }) : t("common.no", { defaultValue: "No" }) },
            { label: t("system_health.failed_24h", { defaultValue: "Failed (24h)" }), value: email.failed_24h },
          ]}
        />
        <StatusCard
          title={t("system_health.payment", { defaultValue: "Payment" })}
          online={payment.configured}
          icon="credit-card"
          items={[
            { label: t("system_health.configured", { defaultValue: "Configured" }), value: payment.configured ? t("common.yes", { defaultValue: "Yes" }) : t("common.no", { defaultValue: "No" }) },
            { label: t("system_health.failed_24h", { defaultValue: "Failed (24h)" }), value: payment.failed_24h },
          ]}
        />
      </View>

      <Text style={adminStyles.sectionTitle}>{t("system_health.alerts", { defaultValue: "Active Alerts" })}</Text>
      {alerts.length === 0 ? (
        <View style={adminStyles.emptyState}>
          <Text style={adminStyles.emptyStateText}>{t("system_health.no_alerts", { defaultValue: "No active alerts." })}</Text>
        </View>
      ) : (
        <View style={adminStyles.card}>
          {alerts.map((alert) => (
            <View key={alert.id} style={[adminStyles.listItem, adminStyles.listItemLast]}>
              <View style={{ flex: 1 }}>
                <Text style={adminStyles.filterChipText}>{alert.title}</Text>
                <Text style={adminStyles.statLabel}>{alert.timestamp} · {alert.severity}</Text>
              </View>
              <View style={[styles.alertActions, { flexDirection: rowDir }]}>
                {!alert.acknowledged && (
                  <Button title={t("system_health.acknowledge", { defaultValue: "Ack" })} variant="outline" size="sm" onPress={() => acknowledgeMutation.mutate(alert.id)} />
                )}
                <Button title={t("system_health.resolve", { defaultValue: "Resolve" })} variant="outline" size="sm" onPress={() => resolveMutation.mutate(alert.id)} />
              </View>
            </View>
          ))}
        </View>
      )}

      <Text style={adminStyles.sectionTitle}>{t("system_health.performance", { defaultValue: "Performance" })}</Text>
      {metricsLoading ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : metrics ? (
        <View style={adminStyles.card}>
          <Text style={adminStyles.statLabel}>{t("system_health.db_avg_ms", { defaultValue: "DB avg query (ms)" })}: {metrics.database_avg_query_ms}</Text>
          <Text style={adminStyles.statLabel}>{t("system_health.cache_hit_rate", { defaultValue: "Cache hit rate %" })}: {metrics.cache_hit_rate_percent}</Text>
        </View>
      ) : null}

      <Text style={adminStyles.sectionTitle}>{t("system_health.error_logs", { defaultValue: "Error Logs" })}</Text>
      <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
        {SEVERITIES.map((s) => {
          const active = logSeverity === s;
          return (
            <Pressable key={s} onPress={() => { setLogSeverity(active ? undefined : s); setLogPage(1); }} style={[adminStyles.filterChip, active ? adminStyles.filterChipActive : adminStyles.filterChipInactive]}>
              <Text style={[adminStyles.filterChipText, active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive]}>{s}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={adminStyles.searchBarWrap}>
        <SearchBar value={logSearch} onChangeText={(v) => { setLogSearch(v); setLogPage(1); }} placeholder={t("system_health.search_logs", { defaultValue: "Search logs..." })} />
      </View>
      <View style={[styles.toolbar, { flexDirection: rowDir }]}>
        <Button title={t("system_health.export_csv", { defaultValue: "Export CSV" })} variant="outline" size="sm" onPress={handleExportLogs} />
        <Button title={t("system_health.clear_logs", { defaultValue: "Clear logs" })} variant="danger" size="sm" onPress={handleClearLogs} />
      </View>
      {logsLoading ? (
        <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 12 }} />
      ) : (
        <View style={adminStyles.card}>
          {logs.length === 0 ? (
            <Text style={adminStyles.emptyStateText}>{t("system_health.no_logs", { defaultValue: "No logs." })}</Text>
          ) : (
            logs.map((log, idx) => (
              <Pressable key={log.id} onPress={() => setSelectedLog(log)} style={[adminStyles.listItem, idx === logs.length - 1 && adminStyles.listItemLast]}>
                <View style={{ flex: 1 }}>
                  <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]} numberOfLines={1}>{log.message}</Text>
                  <Text style={adminStyles.statLabel}>{log.timestamp} · {log.severity} · {log.module}</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={20} color={colors.gray500} />
              </Pressable>
            ))
          )}
          {logsData && (logsData.next || logsData.previous) && (
            <View style={[styles.pagination, { flexDirection: rowDir }]}>
              <Button title={t("common.previous", { defaultValue: "Previous" })} variant="outline" size="sm" onPress={() => setLogPage((p) => Math.max(1, p - 1))} disabled={!logsData.previous} />
              <Text style={adminStyles.statLabel}>{logPage} / {Math.max(1, Math.ceil((logsData.count ?? 0) / 20))}</Text>
              <Button title={t("common.next", { defaultValue: "Next" })} variant="outline" size="sm" onPress={() => setLogPage((p) => p + 1)} disabled={!logsData.next} />
            </View>
          )}
        </View>
      )}

      <Modal visible={!!selectedLog} onClose={() => setSelectedLog(null)} title={t("system_health.log_detail", { defaultValue: "Log detail" })}>
        {selectedLog && (
          <View style={styles.logDetail}>
            <Text style={adminStyles.statLabel}>{t("system_health.timestamp", { defaultValue: "Timestamp" })}: {selectedLog.timestamp}</Text>
            <Text style={adminStyles.statLabel}>{t("system_health.severity", { defaultValue: "Severity" })}: {selectedLog.severity}</Text>
            <Text style={adminStyles.statLabel}>{t("system_health.module", { defaultValue: "Module" })}: {selectedLog.module}</Text>
            <Text style={adminStyles.statLabel}>{t("system_health.message", { defaultValue: "Message" })}: {selectedLog.message}</Text>
            {selectedLog.stack_trace && <Text style={[adminStyles.statLabel, { marginTop: 8 }]}>{selectedLog.stack_trace}</Text>}
            <Button title={t("common.close")} variant="outline" onPress={() => setSelectedLog(null)} style={{ marginTop: 16 }} />
          </View>
        )}
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  toolbar: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  cardRow: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 12 },
  dot: { width: 8, height: 8, borderRadius: 4, marginLeft: 8 },
  statusHeader: { flexDirection: "row", alignItems: "center" },
  statusHeaderRTL: { flexDirection: "row-reverse" },
  alertActions: { gap: 8 },
  pagination: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 12 },
  logDetail: { paddingVertical: 8 },
});
