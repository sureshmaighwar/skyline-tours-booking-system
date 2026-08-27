/**
 * System Health / Monitoring: status cards, error logs, metrics, alerts.
 * Admin can see system issues at a glance; refresh and auto-refresh every 30s.
 */
import React, { useState, useCallback, useMemo, useEffect, useRef } from "react";

import {
  View,
  Text,
  ScrollView,
  Pressable,
  RefreshControl,
  ActivityIndicator,
  StyleSheet,
  I18nManager,
  Platform,
  Share,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { subHours, subDays, isAfter, parseISO } from "date-fns";
import { useTranslation } from "react-i18next";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  Easing,
  useReducedMotion,
} from "react-native-reanimated";

import { ErrorDetailsModal } from "@/components/monitoring/ErrorDetailsModal";
import { Button, Modal, SearchBar, ConfirmDialog } from "@/components/ui";
import { FadeInViewDelayed, SlideUpViewDelayed } from "@/components/ui/Animated";
import { colors } from "@/components/ui/theme";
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
import {
  subscribeMonitoring,
  getAggregatedFailures,
  getFailureCount,
  clearFailures,
  getTopFailingEndpoints,
  type AggregatedFailure,
} from "@/services/monitoring.service";
import { useIncidentStore, type Incident, type IncidentDetailPayload } from "@/store/incidentStore";
import { adminStyles } from "@/styles/adminStyles";

type CapturedApiEvent = {
  id: string;
  at: string;
  severity: "critical" | "error" | "warning" | "info";
  title: string;
  detail: string;
};

type IssueKind = "server" | "client" | "cap" | "inc" | "agg";

type IssueRow = {
  alert: SystemHealthAlert;
  detail: string;
  kind: IssueKind;
  incident?: Incident;
  agg?: AggregatedFailure;
  payload?: IncidentDetailPayload;
};

function mapIncidentSeverity(status: number | null): SystemHealthAlert["severity"] {
  if (status == null) return "error";
  if (status >= 500) return "critical";
  if (status === 401 || status === 404) return "warning";
  if (status === 403) return "error";
  return "error";
}

function mapAggSeverity(cat: string): SystemHealthAlert["severity"] {
  if (cat === "500") return "critical";
  if (cat === "timeout" || cat === "network") return "error";
  if (cat === "401" || cat === "404") return "warning";
  return "error";
}

function issueRowType(row: IssueRow): "API" | "Database" | "Redis" | "Celery" | "Network" {
  if (row.kind === "inc" && row.incident) return row.incident.type;
  const t = (row.alert.title || "").toLowerCase();
  const d = (row.detail || "").toLowerCase();
  if (t.includes("database") || t.includes("db ")) return "Database";
  if (t.includes("redis")) return "Redis";
  if (t.includes("celery")) return "Celery";
  if (d.includes("network") || d.includes("connection")) return "Network";
  return "API";
}

function timeRangeCutoff(range: "1h" | "6h" | "24h" | "7d"): Date {
  const now = new Date();
  if (range === "1h") return subHours(now, 1);
  if (range === "6h") return subHours(now, 6);
  if (range === "24h") return subHours(now, 24);
  return subDays(now, 7);
}

function queryKeyToHealthPath(key: readonly unknown[]): string {
  const k1 = String(key[1] ?? "");
  if (k1 === "system-health") return "GET /api/admin/system-health/";
  if (k1 === "system-health-metrics") return "GET /api/admin/system-health/metrics/";
  if (k1 === "system-health-alerts") return "GET /api/admin/system-health/alerts/";
  if (k1.startsWith("system-health-logs")) return "GET /api/admin/system-health/logs/";
  return `GET /api/admin/${k1 || "?"}`;
}

const SEVERITIES = ["critical", "error", "warning", "info"] as const;
const AUTO_REFRESH_MS = 30000;

const monoFont = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
});

function HeroScanLine() {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0.25);
  useEffect(() => {
    if (reduced) return;
    opacity.value = withRepeat(
      withTiming(0.85, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, [reduced, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.heroScan, style]} pointerEvents="none" />;
}

function PulseDot({ active, color }: { active: boolean; color: string }) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (!active || reduced) {
      scale.value = 1;
      return;
    }
    scale.value = withRepeat(
      withTiming(1.45, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, [active, reduced, scale]);
  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: active && !reduced ? scale.value : 1 }],
    opacity: active && !reduced ? 0.2 + 0.5 * (2.2 - scale.value) : 0,
  }));
  return (
    <View style={styles.pulseDotWrap}>
      {active ? <Animated.View style={[styles.pulseRing, { borderColor: color }, ringStyle]} /> : null}
      <View style={[styles.pulseCore, { backgroundColor: color }]} />
    </View>
  );
}

function MonitoringToast({
  visible,
  message,
  isError,
  onDismiss,
}: {
  visible: boolean;
  message: string;
  isError: boolean;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(visible ? 1 : 0, { duration: reduced ? 0 : 240 });
  }, [visible, reduced, p]);

  useEffect(() => {
    if (!visible || !message) return;
    const id = setTimeout(() => onDismiss(), 4000);
    return () => clearTimeout(id);
  }, [visible, message, onDismiss]);

  const anim = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * 32 }],
  }));
  if (!message) return null;
  return (
    <Animated.View pointerEvents="box-none" style={[styles.toastOverlay, anim]}>
      <Pressable
        accessibilityRole="button"
        onPress={onDismiss}
        style={[styles.toastBar, { borderLeftColor: isError ? colors.errorLight : colors.primaryLight }]}
      >
        <Text style={styles.toastText} numberOfLines={4}>
          {message}
        </Text>
        <Text style={styles.toastDismiss}>{t("common.close", { defaultValue: "OK" })}</Text>
      </Pressable>
    </Animated.View>
  );
}

function SectionHeader({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={styles.sectionHead}>
      {eyebrow ? <Text style={styles.sectionEyebrow}>{eyebrow}</Text> : null}
      <Text style={styles.sectionTitleMain}>{title}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      <View style={styles.sectionAccentRule} />
    </View>
  );
}

function InsightBanner({
  variant,
  title,
  lines,
}: {
  variant: "err" | "warn" | "ok" | "info";
  title: string;
  lines?: string[];
}) {
  const cfg = {
    err: { bg: "rgba(239,68,68,0.12)", border: "rgba(239,68,68,0.45)", icon: "alert-octagon" as const, ic: "#fca5a5" },
    warn: { bg: "rgba(245,158,11,0.12)", border: "rgba(245,158,11,0.45)", icon: "alert" as const, ic: "#fcd34d" },
    ok: { bg: "rgba(16,185,129,0.1)", border: "rgba(16,185,129,0.4)", icon: "check-decagram" as const, ic: "#6ee7b7" },
    info: { bg: "rgba(56,189,248,0.1)", border: "rgba(56,189,248,0.4)", icon: "information" as const, ic: "#7dd3fc" },
  }[variant];
  return (
    <View style={[styles.insightBanner, { backgroundColor: cfg.bg, borderColor: cfg.border }]}>
      <MaterialCommunityIcons name={cfg.icon} size={22} color={cfg.ic} style={styles.insightIcon} />
      <View style={{ flex: 1 }}>
        <Text style={styles.insightTitle}>{title}</Text>
        {lines?.map((line, i) => (
          <Text key={i} style={styles.insightLine}>
            {line}
          </Text>
        ))}
      </View>
    </View>
  );
}

function OpsMetricCard({
  title,
  online,
  items,
  icon,
  footerNote,
  accent,
}: {
  title: string;
  online: boolean;
  items: { label: string; value: string | number | null }[];
  icon: string;
  footerNote?: string;
  accent?: "ok" | "warn" | "err";
}) {
  const statusColor = online ? "#34d399" : "#f87171";
  const accentColor =
    accent === "warn" ? "#fbbf24" : accent === "err" ? "#f87171" : accent === "ok" ? "#34d399" : undefined;
  const isRTL = I18nManager.isRTL;
  return (
    <View
      style={[
        styles.opsMetricCard,
        { minWidth: "47%", maxWidth: "47%" },
        accentColor ? { borderStartWidth: 3, borderStartColor: accentColor } : null,
      ]}
    >
      <View style={[styles.opsMetricHeader, isRTL && styles.statusHeaderRTL]}>
        <View style={[styles.opsIconBadge, { borderColor: `${statusColor}55` }]}>
          <MaterialCommunityIcons name={icon as any} size={20} color={statusColor} />
        </View>
        <Text style={styles.opsMetricTitle} numberOfLines={1}>
          {title}
        </Text>
        <PulseDot active={online} color={statusColor} />
      </View>
      {items.map((item, i) => (
        <View key={i} style={styles.opsMetricRow}>
          <Text style={styles.opsMetricLabel}>{item.label}</Text>
          <Text style={styles.opsMetricValue} numberOfLines={2}>
            {item.value ?? "—"}
          </Text>
        </View>
      ))}
      {footerNote ? <Text style={styles.opsMetricFoot}>{footerNote}</Text> : null}
    </View>
  );
}

function AnimatedMetricBar({ label, percent }: { label: string; percent: number }) {
  const reduced = useReducedMotion();
  const w = useSharedValue(0);
  const safe = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
  useEffect(() => {
    w.value = reduced ? safe : withTiming(safe, { duration: 1100, easing: Easing.out(Easing.cubic) });
  }, [safe, reduced, w]);
  const fillStyle = useAnimatedStyle(() => ({
    width: `${w.value}%`,
  }));
  return (
    <View style={styles.metricBarBlock}>
      <View style={styles.metricBarHead}>
        <Text style={styles.metricBarLabel}>{label}</Text>
        <Text style={styles.metricBarPct}>{safe.toFixed(0)}%</Text>
      </View>
      <View style={styles.metricBarTrack}>
        <Animated.View style={[styles.metricBarFill, fillStyle]} />
      </View>
    </View>
  );
}

function SeverityChip({ severity }: { severity: string }) {
  const s = String(severity).toLowerCase();
  const map: Record<string, { bg: string; fg: string }> = {
    critical: { bg: "rgba(239,68,68,0.2)", fg: "#fecaca" },
    error: { bg: "rgba(248,113,113,0.18)", fg: "#fecaca" },
    warning: { bg: "rgba(245,158,11,0.2)", fg: "#fde68a" },
    info: { bg: "rgba(56,189,248,0.18)", fg: "#bae6fd" },
  };
  const c = map[s] ?? map.info;
  return (
    <View style={[styles.severityChip, { backgroundColor: c.bg }]}>
      <Text style={[styles.severityChipText, { color: c.fg }]}>{severity}</Text>
    </View>
  );
}

export default function SystemHealthScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? "row-reverse" as const : "row";

  /** Default ON so monitoring stays current; user can disable to save battery/data. */
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [logPage, setLogPage] = useState(1);
  const [logSeverity, setLogSeverity] = useState<string | undefined>();
  const [logSearch, setLogSearch] = useState("");
  const [selectedLog, setSelectedLog] = useState<SystemHealthLog | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [clearLogsConfirmOpen, setClearLogsConfirmOpen] = useState(false);
  /** Kept after React Query flips to success (e.g. 401 → refresh → 200) so console-visible failures still appear. */
  const [capturedEvents, setCapturedEvents] = useState<CapturedApiEvent[]>([]);
  const captureDedupeRef = useRef<Map<string, number>>(new Map());
  const [snack, setSnack] = useState<{ visible: boolean; message: string; isError: boolean }>({
    visible: false,
    message: "",
    isError: false,
  });
  const showSnack = useCallback((message: string, isError = false) => {
    setSnack({ visible: true, message, isError });
  }, []);

  const incidents = useIncidentStore((s) => s.incidents);
  const resolveIncidentStore = useIncidentStore((s) => s.resolveIncident);
  const clearResolvedIncidents = useIncidentStore((s) => s.clearResolved);
  const [monitorTick, setMonitorTick] = useState(0);
  useEffect(() => {
    return subscribeMonitoring(() => setMonitorTick((n) => n + 1));
  }, []);

  const [issueSearch, setIssueSearch] = useState("");
  const [sevFilter, setSevFilter] = useState<Record<string, boolean>>({
    critical: true,
    error: true,
    warning: true,
    info: true,
  });
  const [typeFilter, setTypeFilter] = useState<Record<string, boolean>>({
    API: true,
    Database: true,
    Redis: true,
    Celery: true,
    Network: true,
  });
  const [timeRange, setTimeRange] = useState<"1h" | "6h" | "24h" | "7d">("24h");
  const [showResolvedIssues, setShowResolvedIssues] = useState(false);
  const [ignoredIds, setIgnoredIds] = useState<Set<string>>(() => new Set());
  const [detailPayload, setDetailPayload] = useState<IncidentDetailPayload | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [highlightIds, setHighlightIds] = useState<Set<string>>(() => new Set());
  const prevIncidentLen = useRef(0);
  const incidentsHydrated = useRef(false);

  const {
    data: status,
    isLoading: statusLoading,
    isError: statusError,
    error: statusErr,
    refetch: refetchStatus,
  } = useQuery({
    queryKey: ["admin", "system-health"],
    queryFn: getSystemHealth,
    refetchInterval: autoRefresh ? AUTO_REFRESH_MS : false,
  });

  const {
    data: logsData,
    isLoading: logsLoading,
    isError: logsError,
    error: logsErr,
    refetch: refetchLogs,
  } = useQuery({
    queryKey: ["admin", "system-health-logs", logPage, logSeverity, logSearch],
    queryFn: () => getSystemHealthLogs({ page: logPage, page_size: 20, severity: logSeverity, search: logSearch || undefined }),
    refetchInterval: autoRefresh ? AUTO_REFRESH_MS : false,
  });

  const {
    data: metrics,
    isLoading: metricsLoading,
    isError: metricsError,
    error: metricsErr,
    refetch: refetchMetrics,
  } = useQuery({
    queryKey: ["admin", "system-health-metrics"],
    queryFn: getSystemHealthMetrics,
    refetchInterval: autoRefresh ? AUTO_REFRESH_MS : false,
  });

  const alertsQuery = useQuery({
    queryKey: ["admin", "system-health-alerts"],
    queryFn: getSystemHealthAlerts,
    refetchInterval: autoRefresh ? AUTO_REFRESH_MS : false,
  });
  const alertsData = alertsQuery.data;
  const alertsError = alertsQuery.isError;
  const alertsPending = alertsQuery.isPending;
  const alertsErr = alertsQuery.error;
  const refetchAlerts = alertsQuery.refetch;

  const pushCapturedEvent = useCallback((title: string, err: unknown) => {
    const detail =
      axios.isAxiosError(err) && err.response?.status
        ? `HTTP ${err.response.status}: ${axios.isAxiosError(err) ? err.message : String(err)}`
        : axios.isAxiosError(err)
          ? err.message
          : String(err);
    const sev: CapturedApiEvent["severity"] =
      axios.isAxiosError(err) && err.response?.status === 401
        ? "warning"
        : axios.isAxiosError(err) && err.response && err.response.status >= 500
          ? "critical"
          : "error";
    setCapturedEvents((prev) => {
      const row: CapturedApiEvent = {
        id: `cap-m-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        at: new Date().toISOString(),
        severity: sev,
        title,
        detail,
      };
      return [...prev, row].slice(-50);
    });
  }, []);

  const acknowledgeMutation = useMutation({
    mutationFn: acknowledgeSystemHealthAlert,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "system-health-alerts"] });
      showSnack(
        t("system_health.toast_ack_ok", { defaultValue: "Alert acknowledged." }),
        false
      );
    },
    onError: (e) => {
      pushCapturedEvent("POST /api/admin/system-health/alerts/acknowledge/", e);
      showSnack(
        t("system_health.toast_ack_fail", { defaultValue: "Could not acknowledge alert." }),
        true
      );
    },
  });
  const resolveMutation = useMutation({
    mutationFn: resolveSystemHealthAlert,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "system-health-alerts"] });
      showSnack(
        t("system_health.toast_resolve_ok", { defaultValue: "Alert resolved." }),
        false
      );
    },
    onError: (e) => {
      pushCapturedEvent("POST /api/admin/system-health/alerts/resolve/", e);
      showSnack(
        t("system_health.toast_resolve_fail", { defaultValue: "Could not resolve alert." }),
        true
      );
    },
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const results = await Promise.allSettled([
        refetchStatus(),
        refetchLogs(),
        refetchAlerts(),
        refetchMetrics(),
      ]);
      const anyFail = results.some((r) => r.status === "rejected");
      if (anyFail) {
        showSnack(
          t("system_health.toast_refresh_partial", {
            defaultValue: "Refresh finished; some requests still failed. Check Issues & alerts.",
          }),
          true
        );
      } else {
        showSnack(
          t("system_health.toast_refreshed", { defaultValue: "Monitoring data updated." }),
          false
        );
      }
    } finally {
      setRefreshing(false);
    }
  }, [refetchStatus, refetchLogs, refetchAlerts, refetchMetrics, showSnack, t]);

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
      showSnack(
        t("system_health.toast_export_ok", { defaultValue: "Log export started (check your downloads)." }),
        false
      );
    } catch {
      showSnack(
        t("system_health.toast_export_fail", { defaultValue: "Could not export logs." }),
        true
      );
    }
  }, [logSeverity, showSnack, t]);

  const handleClearLogs = useCallback(() => {
    setClearLogsConfirmOpen(true);
  }, []);

  const confirmClearLogs = useCallback(async () => {
    setClearLogsConfirmOpen(false);
    try {
      await clearSystemHealthLogs();
      queryClient.invalidateQueries({ queryKey: ["admin", "system-health-logs"] });
      showSnack(
        t("system_health.toast_logs_cleared", { defaultValue: "Server logs cleared." }),
        false
      );
    } catch {
      showSnack(
        t("system_health.toast_logs_clear_fail", { defaultValue: "Could not clear logs on the server." }),
        true
      );
    }
  }, [queryClient, showSnack, t]);

  const clearCapturedEvents = useCallback(() => {
    setCapturedEvents([]);
    captureDedupeRef.current.clear();
    showSnack(
      t("system_health.toast_events_cleared", { defaultValue: "Session event list cleared." }),
      false
    );
  }, [showSnack, t]);

  const removeCapturedById = useCallback((id: string) => {
    setCapturedEvents((prev) => prev.filter((e) => e.id !== id));
  }, []);

  useEffect(() => {
    if (!incidentsHydrated.current) {
      incidentsHydrated.current = true;
      prevIncidentLen.current = incidents.length;
      return;
    }
    if (incidents.length > prevIncidentLen.current) {
      const newItems = incidents.slice(prevIncidentLen.current);
      const ids = newItems.filter((i) => !i.resolved).map((i) => i.id);
      if (ids.length) {
        setHighlightIds(new Set(ids));
        const t = setTimeout(() => setHighlightIds(new Set()), 4500);
        prevIncidentLen.current = incidents.length;
        return () => clearTimeout(t);
      }
    }
    prevIncidentLen.current = incidents.length;
  }, [incidents]);

  const logs = logsData?.results ?? [];

  const alertsFromStatus = useMemo((): SystemHealthAlert[] => {
    if (!status) return [];
    const ts = status.last_check_at ?? "";
    const out: SystemHealthAlert[] = [];
    if (!status.database?.online) {
      out.push({
        id: "syshealth-database",
        title: t("system_health.alert_db_down", { defaultValue: "Database connection check failed" }),
        severity: "critical",
        timestamp: ts,
      });
    }
    if (!status.redis?.online) {
      out.push({
        id: "syshealth-redis",
        title: t("system_health.alert_redis_down", { defaultValue: "Redis / application cache is unreachable" }),
        severity: "error",
        timestamp: ts,
      });
    }
    const celery = status.celery;
    if (celery?.broker_reachable === false) {
      out.push({
        id: "syshealth-celery-broker",
        title: t("system_health.alert_celery_broker", {
          defaultValue: "Celery broker (Redis) unreachable — check Redis and CELERY_BROKER_URL",
        }),
        severity: "error",
        timestamp: ts,
      });
    } else if (celery?.broker_reachable && !celery?.online) {
      out.push({
        id: "syshealth-celery",
        title: t("system_health.alert_celery_workers", {
          defaultValue:
            "No Celery workers — from backend folder run: celery -A config worker -l info (Windows: -P solo)",
        }),
        severity: "warning",
        timestamp: ts,
      });
    }
    const locks = status.door_locks;
    if (locks && locks.total > 0) {
      if (locks.offline > 0) {
        out.push({
          id: "syshealth-door-locks-offline",
          title: t("system_health.alert_locks_offline", {
            defaultValue: "{{offline}} door lock(s) offline ({{total}} total)",
            offline: locks.offline,
            total: locks.total,
          }),
          severity: "warning",
          timestamp: ts,
        });
      }
      if (locks.battery_alerts > 0) {
        out.push({
          id: "syshealth-door-locks-battery",
          title: t("system_health.alert_locks_battery", {
            defaultValue: "{{count}} door lock low-battery alert(s)",
            count: locks.battery_alerts,
          }),
          severity: "warning",
          timestamp: ts,
        });
      }
    }
    return out;
  }, [status, t]);

  /** Always merge server-derived issues (DB, Redis) with API alerts — do not hide Redis when API returns other rows. */
  const alerts = useMemo(() => {
    const fromApi = alertsError || alertsPending ? [] : (alertsData?.results ?? []);
    const seen = new Set<string>();
    const out: SystemHealthAlert[] = [];
    for (const a of [...alertsFromStatus, ...fromApi]) {
      const id = String(a.id);
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(a);
    }
    return out;
  }, [alertsFromStatus, alertsError, alertsPending, alertsData]);

  const apiErrorText = useCallback(
    (err: unknown) => {
      if (axios.isAxiosError(err)) {
        if (!err.response) {
          const code = err.code;
          if (code === "ECONNABORTED" || err.message?.toLowerCase().includes("timeout")) {
            return t("system_health.error_timeout", { defaultValue: "Request timed out. Is the API running?" });
          }
          return t("system_health.error_network", {
            defaultValue: "Cannot reach the API (connection refused or reset). Start the backend on port 8000.",
          });
        }
        const status = err.response.status;
        if (status === 401) {
          return t("system_health.error_401", {
            defaultValue:
              "Unauthorized (401). The app will refresh the token and retry; if this keeps appearing, sign in again.",
          });
        }
        if (status === 403) {
          return t("system_health.error_403", {
            defaultValue: "Forbidden (403). Your account may not have access to this admin endpoint.",
          });
        }
        const raw = err.response.data;
        if (raw && typeof raw === "object") {
          const d = (raw as { detail?: unknown; message?: string }).detail;
          if (typeof d === "string" && d.trim()) return d;
          if (Array.isArray(d)) return d.map(String).join(" ");
          const msg = (raw as { message?: string }).message;
          if (msg) return String(msg);
        }
      }
      const ax = err as { message?: string; response?: { data?: { message?: string; detail?: string } } };
      return ax?.response?.data?.detail || ax?.response?.data?.message || ax?.message || t("system_health.api_error", { defaultValue: "Request failed" });
    },
    [t]
  );

  /** Record each query error once per errorUpdatedAt so 401s stay visible after refresh+retry clears isError. */
  useEffect(() => {
    return queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated") return;
      const q = event.query;
      const key = q.queryKey as unknown[];
      if (!Array.isArray(key) || key[0] !== "admin") return;
      const k1 = String(key[1] ?? "");
      if (k1 !== "system-health" && !k1.startsWith("system-health")) return;
      if (q.state.status !== "error" || !q.state.error) return;
      const hash = q.queryHash;
      const eu = q.state.errorUpdatedAt ?? 0;
      if (captureDedupeRef.current.get(hash) === eu) return;
      captureDedupeRef.current.set(hash, eu);
      const path = queryKeyToHealthPath(key);
      const err = q.state.error;
      const st = axios.isAxiosError(err) ? err.response?.status : undefined;
      const suffix = st != null ? ` → HTTP ${st}` : "";
      const sev: CapturedApiEvent["severity"] =
        st === 401 ? "warning" : st != null && st >= 500 ? "critical" : "error";
      setCapturedEvents((prev) => {
        const id = `cap-q-${eu}-${hash.slice(0, 48)}`;
        if (prev.some((p) => p.id === id)) return prev;
        const row: CapturedApiEvent = {
          id,
          at: new Date().toISOString(),
          severity: sev,
          title: `${path}${suffix}`,
          detail: apiErrorText(err),
        };
        return [...prev, row].slice(-50);
      });
    });
  }, [queryClient, apiErrorText]);

  const clientMonitoringIssues = useMemo(() => {
    const rows: { id: string; severity: "critical" | "error" | "warning" | "info"; title: string; detail: string }[] = [];
    if (statusError) {
      rows.push({
        id: "client-status",
        severity: "critical",
        title: t("system_health.issue_status_endpoint", { defaultValue: "GET /admin/system-health/ failed" }),
        detail: apiErrorText(statusErr),
      });
    }
    if (logsError) {
      rows.push({
        id: "client-logs",
        severity: "error",
        title: t("system_health.issue_logs_endpoint", { defaultValue: "GET /admin/system-health/logs/ failed" }),
        detail: apiErrorText(logsErr),
      });
    }
    if (alertsError) {
      rows.push({
        id: "client-alerts",
        severity: "error",
        title: t("system_health.issue_alerts_endpoint", { defaultValue: "GET /admin/system-health/alerts/ failed" }),
        detail: apiErrorText(alertsErr),
      });
    }
    if (metricsError) {
      rows.push({
        id: "client-metrics",
        severity: "warning",
        title: t("system_health.issue_metrics_endpoint", { defaultValue: "GET /admin/system-health/metrics/ failed" }),
        detail: apiErrorText(metricsErr),
      });
    }
    return rows;
  }, [statusError, statusErr, logsError, logsErr, alertsError, alertsErr, metricsError, metricsErr, apiErrorText, t]);

  const healthFailedCount = [statusError, logsError, alertsError, metricsError].filter(Boolean).length;
  const monitoringEndpointsHealthy = healthFailedCount === 0;

  const aggregatedFailures = useMemo(() => getAggregatedFailures(), [monitorTick, statusError, logsError, alertsError, metricsError]);

  const issueRowsAll = useMemo((): IssueRow[] => {
    const rank = (s: string) => {
      const o: Record<string, number> = { critical: 0, error: 1, warning: 2, info: 3 };
      return o[String(s).toLowerCase()] ?? 9;
    };
    const rows: IssueRow[] = [];

    for (const a of alerts) {
      rows.push({
        alert: a,
        detail: "",
        kind: "server",
      });
    }
    for (const c of clientMonitoringIssues) {
      rows.push({
        alert: {
          id: c.id,
          title: c.title,
          severity: c.severity,
          timestamp: new Date().toISOString(),
        },
        detail: c.detail,
        kind: "client",
      });
    }
    for (const e of capturedEvents) {
      rows.push({
        alert: { id: e.id, title: e.title, severity: e.severity, timestamp: e.at },
        detail: e.detail,
        kind: "cap",
      });
    }
    for (const inc of incidents) {
      if (!showResolvedIssues && inc.resolved) continue;
      if (ignoredIds.has(inc.id)) continue;
      rows.push({
        alert: {
          id: inc.id,
          title: `${inc.type}: ${inc.endpoint}`,
          severity: mapIncidentSeverity(inc.status),
          timestamp: inc.timestamp,
        },
        detail: inc.message,
        kind: "inc",
        incident: inc,
        payload: inc.detail,
      });
    }
    for (const agg of aggregatedFailures) {
      const aid = `agg-${agg.endpointKey}`;
      if (ignoredIds.has(aid)) continue;
      rows.push({
        alert: {
          id: aid,
          title: t("system_health.api_endpoint_failure", { defaultValue: "API endpoint failure" }),
          severity: mapAggSeverity(agg.category),
          timestamp: agg.lastAt,
        },
        detail: `${agg.method} ${agg.url} — ${agg.lastMessage} (${agg.count}×)`,
        kind: "agg",
        agg,
      });
    }

    rows.sort((a, b) => rank(a.alert.severity) - rank(b.alert.severity));
    const seen = new Set<string>();
    const deduped: IssueRow[] = [];
    for (const r of rows) {
      const k = `${String(r.alert.severity).toLowerCase()}|${r.alert.title}|${(r.detail || "").slice(0, 120)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      deduped.push(r);
    }
    return deduped;
  }, [
    alerts,
    clientMonitoringIssues,
    capturedEvents,
    incidents,
    showResolvedIssues,
    ignoredIds,
    aggregatedFailures,
    t,
  ]);

  const issueRowsFiltered = useMemo(() => {
    const cutoff = timeRangeCutoff(timeRange);
    const q = issueSearch.trim().toLowerCase();
    return issueRowsAll.filter((row) => {
      if (ignoredIds.has(String(row.alert.id))) return false;
      const ts = Date.parse(row.alert.timestamp);
      if (Number.isFinite(ts) && !isAfter(new Date(ts), cutoff)) return false;
      const sev = String(row.alert.severity).toLowerCase();
      if (sevFilter[sev] === false) return false;
      const typ = issueRowType(row);
      if (typeFilter[typ] === false) return false;
      if (q) {
        const blob = `${row.alert.title} ${row.detail}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [issueRowsAll, timeRange, issueSearch, sevFilter, typeFilter, ignoredIds]);

  const stats24h = useMemo(() => {
    const c = subHours(new Date(), 24);
    let inc = 0;
    for (const i of incidents) {
      try {
        if (isAfter(parseISO(i.timestamp), c)) inc += 1;
      } catch {
        /* ignore */
      }
    }
    const cat: Record<string, number> = {};
    for (const a of aggregatedFailures) {
      try {
        if (isAfter(parseISO(a.lastAt), c)) cat[a.category] = (cat[a.category] || 0) + a.count;
      } catch {
        /* ignore */
      }
    }
    const trend =
      aggregatedFailures.length >= 6
        ? t("system_health.trend_busy", { defaultValue: "Elevated failure volume — check top endpoints." })
        : t("system_health.trend_stable", { defaultValue: "Within normal range for this session." });
    const hourBuckets = new Array(24).fill(0) as number[];
    for (const i of incidents) {
      try {
        const d = parseISO(i.timestamp);
        if (!isAfter(d, c)) continue;
        const h = d.getHours();
        hourBuckets[h] = (hourBuckets[h] || 0) + 1;
      } catch {
        /* ignore */
      }
    }
    const hourMax = Math.max(1, ...hourBuckets);
    return { inc, cat, top5: getTopFailingEndpoints(5), trend, hourBuckets, hourMax };
  }, [incidents, aggregatedFailures, monitorTick, t]);

  const exportIssuesJson = useCallback(async () => {
    try {
      const payload = issueRowsFiltered.map((r) => ({
        id: r.alert.id,
        severity: r.alert.severity,
        title: r.alert.title,
        detail: r.detail,
        timestamp: r.alert.timestamp,
        kind: r.kind,
      }));
      const text = JSON.stringify(payload, null, 2);
      if (Platform.OS === "web" && typeof Blob !== "undefined") {
        const blob = new Blob([text], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "issues_export.json";
        a.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({ message: text, title: "Issues export" });
      }
      showSnack(t("system_health.export_ok", { defaultValue: "Export ready." }), false);
    } catch {
      showSnack(t("system_health.export_fail", { defaultValue: "Export failed." }), true);
    }
  }, [issueRowsFiltered, showSnack, t]);

  const exportIssuesCsv = useCallback(async () => {
    try {
      const esc = (s: string) => `"${String(s).replace(/"/g, '""')}"`;
      const lines = [
        "severity,kind,title,detail,timestamp,id",
        ...issueRowsFiltered.map((r) =>
          [r.alert.severity, r.kind, r.alert.title, r.detail, r.alert.timestamp, String(r.alert.id)]
            .map(esc)
            .join(",")
        ),
      ];
      const body = lines.join("\n");
      if (Platform.OS === "web" && typeof Blob !== "undefined") {
        const blob = new Blob([body], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "issues_export.csv";
        a.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({ message: body, title: "Issues CSV" });
      }
      showSnack(t("system_health.export_ok", { defaultValue: "Export ready." }), false);
    } catch {
      showSnack(t("system_health.export_fail", { defaultValue: "Export failed." }), true);
    }
  }, [issueRowsFiltered, showSnack, t]);

  const handleClearAggregated = useCallback(() => {
    clearFailures();
    setMonitorTick((n) => n + 1);
    showSnack(t("system_health.agg_cleared", { defaultValue: "Session API failure aggregates cleared." }), false);
  }, [showSnack, t]);

  const handleEmailReport = useCallback(() => {
    showSnack(
      t("system_health.email_report_na", { defaultValue: "Send to admin email is not configured on this build." }),
      true
    );
  }, [showSnack, t]);

  const handleRestartServicesStub = useCallback(() => {
    showSnack(
      t("system_health.restart_na", { defaultValue: "Service restart is only available from the server / deployment tool." }),
      true
    );
  }, [showSnack, t]);

  const toggleSev = useCallback((s: string) => {
    setSevFilter((f) => ({ ...f, [s]: !f[s] }));
  }, []);

  const toggleTyp = useCallback((s: string) => {
    setTypeFilter((f) => ({ ...f, [s]: !f[s] }));
  }, []);

  const serverDerivedIssueCount = alertsFromStatus.length;
  const sessionFullyHealthy =
    monitoringEndpointsHealthy && capturedEvents.length === 0 && serverDerivedIssueCount === 0;

  if (statusLoading && !status && !statusError) {
    return (
      <View style={styles.loadingWrap}>
        <View style={styles.loadingCard}>
          <ActivityIndicator size="large" color="#38bdf8" />
          <Text style={styles.loadingText}>
            {t("system_health.loading_ops", { defaultValue: "Syncing operations data…" })}
          </Text>
        </View>
      </View>
    );
  }

  const db = status?.database ?? { online: false, latency_ms: null, last_backup: null, storage_used_mb: null };
  const api = status?.api ?? {
    online: true,
    response_time_avg_ms: 0,
    requests_per_minute: null,
    error_rate_percent: 0,
    placeholder_metrics: true,
  };
  const redis = status?.redis ?? { online: false, memory_used_mb: null, connected_clients: null };
  const locks = status?.door_locks ?? { total: 0, online: 0, offline: 0, battery_alerts: 0 };
  const email = status?.email_service ?? { configured: false, last_sent_at: null, failed_24h: 0 };
  const payment = status?.payment_gateway ?? { configured: false, last_transaction_at: null, failed_24h: 0 };

  const heroPulseColor =
    statusError || healthFailedCount > 0
      ? colors.error
      : !sessionFullyHealthy
        ? colors.warning
        : colors.success;

  return (
    <View style={styles.screenRoot}>
    <ScrollView
      style={[adminStyles.screen, styles.opsScreen]}
      contentContainerStyle={styles.opsScrollContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38bdf8" colors={["#38bdf8", "#818cf8"]} />
      }
    >
      <SlideUpViewDelayed delayMs={0} style={styles.heroWrap}>
        <View style={styles.heroInner}>
          <View style={styles.heroGrid} pointerEvents="none" />
          <View style={styles.heroGlowTL} />
          <View style={styles.heroGlowBR} />
          <HeroScanLine />
          <View style={[styles.heroTopRow, { flexDirection: rowDir }]}>
            <View style={[styles.heroLivePill, { flexDirection: rowDir }]}>
              <PulseDot active color={heroPulseColor} />
              <Text style={styles.heroLiveText}>{t("system_health.live_badge")}</Text>
            </View>
            <MaterialCommunityIcons name="radar" size={22} color="rgba(148,163,184,0.9)" />
          </View>
          <View style={[styles.heroSignalRow, { flexDirection: rowDir }]}>
            {[0.35, 0.6, 0.9, 0.5, 0.75].map((o, i) => (
              <View key={i} style={[styles.heroSignalBar, { opacity: o }]} />
            ))}
          </View>
          <MaterialCommunityIcons name="heart-pulse" size={36} color="#38bdf8" style={{ marginTop: 14 }} />
          <Text style={styles.heroKicker}>
            {t("system_health.hero_kicker", { defaultValue: "MONITORING · ADMIN" })}
          </Text>
          <Text style={styles.heroTitle}>
            {t("system_health.hero_title", { defaultValue: "Operations center" })}
          </Text>
          <Text style={styles.heroSubtitle}>
            {t("system_health.hero_subtitle", {
              defaultValue: "Infrastructure signals, admin API health, and server logs in one place.",
            })}
          </Text>
          <Text style={styles.heroMeta}>
            {t("system_health.last_check", { defaultValue: "Last check" })}:{" "}
            <Text style={styles.heroMetaMono}>{status?.last_check_at ?? "—"}</Text>
          </Text>
        </View>
      </SlideUpViewDelayed>

      <FadeInViewDelayed delayMs={40}>
        <View style={[styles.kpiStrip, { flexDirection: rowDir }]}>
          <View style={styles.kpiTile}>
            <Text style={styles.kpiVal}>{issueRowsAll.length}</Text>
            <Text style={styles.kpiLab}>{t("system_health.kpi_alerts", { defaultValue: "Open signals" })}</Text>
          </View>
          <View style={styles.kpiTile}>
            <Text style={styles.kpiVal}>{getFailureCount()}</Text>
            <Text style={styles.kpiLab}>{t("system_health.kpi_api_fails", { defaultValue: "API fails (session)" })}</Text>
          </View>
          <View style={styles.kpiTile}>
            <Text style={[styles.kpiVal, { color: monitoringEndpointsHealthy ? "#6ee7b7" : "#fca5a5" }]}>
              {monitoringEndpointsHealthy ? "OK" : "!"}
            </Text>
            <Text style={styles.kpiLab}>{t("system_health.kpi_api", { defaultValue: "Admin API" })}</Text>
          </View>
          <View style={styles.kpiTile}>
            <Text style={styles.kpiVal}>{capturedEvents.length}</Text>
            <Text style={styles.kpiLab}>{t("system_health.kpi_session", { defaultValue: "Session events" })}</Text>
          </View>
        </View>
      </FadeInViewDelayed>

      <FadeInViewDelayed delayMs={80}>
        <View style={[styles.opsDock, { flexDirection: rowDir }]}>
          <Pressable
            onPress={() => {
              setAutoRefresh(!autoRefresh);
              showSnack(
                !autoRefresh
                  ? t("system_health.toast_auto_on", { defaultValue: "Auto-refresh every 30s enabled." })
                  : t("system_health.toast_auto_off", { defaultValue: "Auto-refresh disabled." }),
                false
              );
            }}
            style={[styles.dockChip, autoRefresh && styles.dockChipOn]}
          >
            <MaterialCommunityIcons
              name={autoRefresh ? "sync" : "sync-off"}
              size={18}
              color={autoRefresh ? "#0f172a" : "#94a3b8"}
            />
            <Text style={[styles.dockChipText, autoRefresh && styles.dockChipTextOn]}>
              {autoRefresh
                ? t("system_health.auto_refresh_on", { defaultValue: "Auto-refresh ON" })
                : t("system_health.auto_refresh_off", { defaultValue: "Auto-refresh OFF" })}
            </Text>
          </Pressable>
          <Pressable
            onPress={onRefresh}
            style={styles.dockIconBtn}
            accessibilityRole="button"
            accessibilityLabel={t("common.retry")}
          >
            <MaterialCommunityIcons name="refresh" size={22} color="#e2e8f0" />
          </Pressable>
          {capturedEvents.length > 0 ? (
            <Pressable onPress={clearCapturedEvents} style={styles.dockGhostBtn} accessibilityRole="button">
              <MaterialCommunityIcons name="broom" size={20} color="#94a3b8" />
              <Text style={styles.dockGhostText}>
                {t("system_health.clear_session_events", { defaultValue: "Clear events" })}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <View style={[styles.opsDock, styles.opsDockSecond, { flexDirection: rowDir }]}>
          <Pressable onPress={clearResolvedIncidents} style={styles.dockGhostBtn} accessibilityRole="button">
            <MaterialCommunityIcons name="playlist-remove" size={20} color="#94a3b8" />
            <Text style={styles.dockGhostText}>
              {t("system_health.clear_resolved", { defaultValue: "Clear resolved" })}
            </Text>
          </Pressable>
          <Pressable onPress={exportIssuesJson} style={styles.dockGhostBtn} accessibilityRole="button">
            <MaterialCommunityIcons name="code-json" size={20} color="#94a3b8" />
            <Text style={styles.dockGhostText}>{t("system_health.format_json")}</Text>
          </Pressable>
          <Pressable onPress={exportIssuesCsv} style={styles.dockGhostBtn} accessibilityRole="button">
            <MaterialCommunityIcons name="file-delimited-outline" size={20} color="#94a3b8" />
            <Text style={styles.dockGhostText}>{t("system_health.format_csv")}</Text>
          </Pressable>
          <Pressable onPress={handleEmailReport} style={styles.dockGhostBtn} accessibilityRole="button">
            <MaterialCommunityIcons name="email-outline" size={20} color="#94a3b8" />
            <Text style={styles.dockGhostText}>{t("system_health.email_report", { defaultValue: "Email" })}</Text>
          </Pressable>
          <Pressable onPress={handleRestartServicesStub} style={styles.dockGhostBtn} accessibilityRole="button">
            <MaterialCommunityIcons name="restart" size={20} color="#94a3b8" />
            <Text style={styles.dockGhostText}>{t("system_health.restart", { defaultValue: "Restart" })}</Text>
          </Pressable>
          <Pressable onPress={handleClearAggregated} style={styles.dockGhostBtn} accessibilityRole="button">
            <MaterialCommunityIcons name="chart-line-variant" size={20} color="#94a3b8" />
            <Text style={styles.dockGhostText}>
              {t("system_health.clear_agg", { defaultValue: "Reset counts" })}
            </Text>
          </Pressable>
        </View>
      </FadeInViewDelayed>

      <FadeInViewDelayed delayMs={100}>
        <SectionHeader
          eyebrow={t("system_health.status_eyebrow", { defaultValue: "OVERVIEW" })}
          title={t("system_health.status", { defaultValue: "System status" })}
          subtitle={t("system_health.status_desc", {
            defaultValue: "Live posture from health endpoints and this admin session.",
          })}
        />
      </FadeInViewDelayed>
      {statusError ? (
        <InsightBanner
          variant="err"
          title={t("system_health.status_fetch_failed", {
            defaultValue: "Could not load system health from the server.",
          })}
          lines={[apiErrorText(statusErr)]}
        />
      ) : null}
      {healthFailedCount > 0 ? (
        <InsightBanner
          variant="err"
          title={t("system_health.live_monitoring_title", { defaultValue: "Automatic checks (this screen)" })}
          lines={[
            t("system_health.live_monitoring_four", {
              failed: healthFailedCount,
              defaultValue: "{{failed}} of 4 admin monitor requests failed (health, logs, alerts, metrics).",
            }),
            ...clientMonitoringIssues.map((row) => `${row.title}: ${row.detail}`),
          ]}
        />
      ) : !statusLoading && status && !statusError ? (
        sessionFullyHealthy ? (
          <InsightBanner
            variant="ok"
            title={t("system_health.monitoring_ok", { defaultValue: "All system-health API checks succeeded." })}
          />
        ) : (
          <View style={styles.bannerStack}>
            {serverDerivedIssueCount > 0 ? (
              <InsightBanner
                variant="err"
                title={t("system_health.backend_issues_banner", {
                  count: serverDerivedIssueCount,
                  defaultValue:
                    "Backend health: {{count}} open issue(s) (e.g. database or Redis). See tiles and Issues & alerts.",
                })}
              />
            ) : null}
            {capturedEvents.length > 0 ? (
              <InsightBanner
                variant="warn"
                title={t("system_health.session_captures_banner", {
                  count: capturedEvents.length,
                  defaultValue:
                    "{{count}} API failure(s) recorded this session (including brief 401s before token refresh). See Issues & alerts.",
                })}
              />
            ) : null}
          </View>
        )
      ) : null}
      <FadeInViewDelayed delayMs={120}>
        <SectionHeader
          eyebrow={t("system_health.infra_eyebrow", { defaultValue: "INFRASTRUCTURE" })}
          title={t("system_health.infra_title", { defaultValue: "Service mesh" })}
          subtitle={t("system_health.infra_sub", {
            defaultValue: "Core dependencies that bookings and admin tools rely on.",
          })}
        />
      <View style={[styles.cardRow, { flexDirection: rowDir }]}>
        <OpsMetricCard
          title={t("system_health.database", { defaultValue: "Database" })}
          online={db.online}
          icon="database"
          accent={db.online ? undefined : "err"}
          items={[
            { label: t("system_health.latency_ms", { defaultValue: "Latency (ms)" }), value: db.latency_ms },
            { label: t("system_health.last_backup", { defaultValue: "Last backup" }), value: db.last_backup ?? "—" },
          ]}
        />
        <OpsMetricCard
          title={t("system_health.api", { defaultValue: "API" })}
          online={monitoringEndpointsHealthy}
          icon="api"
          accent={!monitoringEndpointsHealthy ? "err" : capturedEvents.length > 0 ? "warn" : undefined}
          items={[
            {
              label: t("system_health.admin_monitor_routes", { defaultValue: "Admin monitor routes" }),
              value: monitoringEndpointsHealthy
                ? capturedEvents.length > 0
                  ? t("system_health.monitor_ok_session_events", {
                      defaultValue: "OK now · {{n}} session event(s)",
                      n: capturedEvents.length,
                    })
                  : t("system_health.all_ok", { defaultValue: "OK (4/4)" })
                : t("system_health.monitor_failed_count", {
                    defaultValue: "{{failed}} of 4 failed",
                    failed: healthFailedCount,
                  }),
            },
            {
              label: t("system_health.avg_response_ms", { defaultValue: "Avg response (ms)" }),
              value: monitoringEndpointsHealthy ? api.response_time_avg_ms : "—",
            },
            {
              label: t("system_health.error_rate", { defaultValue: "Error rate %" }),
              value: monitoringEndpointsHealthy ? api.error_rate_percent : "—",
            },
          ]}
          footerNote={
            [
              api.placeholder_metrics
                ? t("system_health.api_placeholder_note", {
                    defaultValue: "Server metrics are placeholders; green here means these health endpoints responded.",
                  })
                : "",
              capturedEvents.length > 0
                ? t("system_health.api_session_events_note", {
                    defaultValue: "Session event log lists recent failures even after a successful retry.",
                  })
                : "",
            ]
              .filter(Boolean)
              .join("\n") || undefined
          }
        />
      </View>
      </FadeInViewDelayed>
      <FadeInViewDelayed delayMs={170}>
      <View style={[styles.cardRow, { flexDirection: rowDir }]}>
        <OpsMetricCard
          title={t("system_health.redis", { defaultValue: "Redis" })}
          online={redis.online}
          icon="server"
          accent={redis.online ? undefined : "err"}
          items={[
            { label: t("system_health.memory_mb", { defaultValue: "Memory (MB)" }), value: redis.memory_used_mb },
            { label: t("system_health.clients", { defaultValue: "Clients" }), value: redis.connected_clients },
          ]}
        />
        <OpsMetricCard
          title={t("system_health.door_locks", { defaultValue: "Door Locks" })}
          online={locks.total === 0 || (locks.offline === 0 && locks.total > 0)}
          icon="lock"
          accent={
            locks.total > 0 && locks.offline > 0 ? "warn" : undefined
          }
          items={[
            { label: t("system_health.total", { defaultValue: "Total" }), value: locks.total },
            { label: t("system_health.online", { defaultValue: "Online" }), value: locks.online },
            { label: t("system_health.offline", { defaultValue: "Offline" }), value: locks.offline },
            { label: t("system_health.battery_alerts", { defaultValue: "Battery alerts" }), value: locks.battery_alerts },
          ]}
        />
      </View>
      </FadeInViewDelayed>
      <FadeInViewDelayed delayMs={220}>
      <View style={[styles.cardRow, { flexDirection: rowDir }]}>
        <OpsMetricCard
          title={t("system_health.email", { defaultValue: "Email" })}
          online={email.configured}
          icon="email"
          accent={email.configured ? undefined : "warn"}
          items={[
            { label: t("system_health.configured", { defaultValue: "Configured" }), value: email.configured ? t("common.yes", { defaultValue: "Yes" }) : t("common.no", { defaultValue: "No" }) },
            { label: t("system_health.failed_24h", { defaultValue: "Failed (24h)" }), value: email.failed_24h },
          ]}
        />
        <OpsMetricCard
          title={t("system_health.payment", { defaultValue: "Payment" })}
          online={payment.configured}
          icon="credit-card"
          accent={payment.configured ? undefined : "warn"}
          items={[
            { label: t("system_health.configured", { defaultValue: "Configured" }), value: payment.configured ? t("common.yes", { defaultValue: "Yes" }) : t("common.no", { defaultValue: "No" }) },
            { label: t("system_health.failed_24h", { defaultValue: "Failed (24h)" }), value: payment.failed_24h },
          ]}
        />
      </View>
      </FadeInViewDelayed>

      <FadeInViewDelayed delayMs={260}>
        <SectionHeader
          eyebrow={t("system_health.alerts_eyebrow", { defaultValue: "INCIDENTS" })}
          title={t("system_health.alerts", { defaultValue: "Issues & alerts" })}
          subtitle={t("system_health.alerts_subtitle", {
            defaultValue: "Combines automatic request failures, server health, and cached alerts.",
          })}
        />
        <View style={styles.statsPanel}>
          <Text style={styles.statsTitle}>
            {t("system_health.error_stats_24h", { defaultValue: "Error statistics (24h window)" })}
          </Text>
          <Text style={styles.statsLine}>
            {t("system_health.stats_incidents", {
              defaultValue: "Session incidents (24h): {{n}}",
              n: stats24h.inc,
            })}
          </Text>
          <Text style={styles.statsLine}>
            {t("system_health.stats_agg_total", {
              defaultValue: "Aggregated API failures (24h) by type: {{s}}",
              s:
                Object.keys(stats24h.cat).length > 0
                  ? Object.entries(stats24h.cat)
                      .map(([k, v]) => `${k}:${v}`)
                      .join(", ")
                  : "—",
            })}
          </Text>
          {Object.keys(stats24h.cat).length > 0 ? (
            <View style={[styles.pieStrip, { flexDirection: rowDir }]}>
              {Object.entries(stats24h.cat).map(([k, v]) => {
                const total = Object.values(stats24h.cat).reduce((a, b) => a + b, 0) || 1;
                const flex = Math.max(1, Math.round((v / total) * 100));
                const hue =
                  k === "500"
                    ? "#ef4444"
                    : k === "network" || k === "timeout"
                      ? "#f97316"
                      : k === "401" || k === "404"
                        ? "#eab308"
                        : "#38bdf8";
                return <View key={k} style={[styles.pieSeg, { flex, backgroundColor: hue }]} />;
              })}
            </View>
          ) : null}
          <Text style={styles.statsSubtitle}>
            {t("system_health.errors_by_hour", { defaultValue: "Incidents by hour (24h, local time)" })}
          </Text>
          <View style={[styles.hourStrip, { flexDirection: rowDir }]}>
            {stats24h.hourBuckets.map((n, h) => {
              const hPx = Math.max(2, Math.round((n / stats24h.hourMax) * 36));
              return (
                <View key={h} style={styles.hourCell}>
                  <View style={styles.hourBarTrack}>
                    <View style={[styles.hourBarFill, { height: hPx }]} />
                  </View>
                  <Text style={styles.hourLab}>{h}</Text>
                </View>
              );
            })}
          </View>
          <Text style={styles.statsSubtitle}>{t("system_health.top_endpoints", { defaultValue: "Top failing endpoints" })}</Text>
          {stats24h.top5.length === 0 ? (
            <Text style={styles.statsMuted}>—</Text>
          ) : (
            stats24h.top5.map((a, i) => {
              const max = Math.max(1, stats24h.top5[0]?.count ?? 1);
              const pct = (a.count / max) * 100;
              return (
                <View key={a.endpointKey} style={styles.statsBarRow}>
                  <Text style={styles.statsBarLab} numberOfLines={1}>
                    {i + 1}. {a.method} {a.url}
                  </Text>
                  <View style={styles.statsBarTrack}>
                    <View style={[styles.statsBarFill, { width: `${pct}%` }]} />
                  </View>
                  <Text style={styles.statsBarCnt}>{a.count}</Text>
                </View>
              );
            })
          )}
          <Text style={styles.statsTrend}>{stats24h.trend}</Text>
        </View>
        <View style={styles.issueFilters}>
          <View style={styles.logSearchInset}>
            <SearchBar
              value={issueSearch}
              onChangeText={setIssueSearch}
              placeholder={t("system_health.search_issues", { defaultValue: "Search issues…" })}
            />
          </View>
          <Text style={styles.filterLabel}>{t("system_health.filter_severity", { defaultValue: "Severity" })}</Text>
          <View style={[styles.logToolbar, { flexDirection: rowDir }]}>
            {SEVERITIES.map((s) => {
              const on = sevFilter[s] !== false;
              return (
                <Pressable key={s} onPress={() => toggleSev(s)} style={[styles.logSevChip, on && styles.logSevChipOn]}>
                  <Text style={[styles.logSevChipText, on && styles.logSevChipTextOn]}>{s}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.filterLabel}>{t("system_health.filter_type", { defaultValue: "Type" })}</Text>
          <View style={[styles.logToolbar, { flexDirection: rowDir }]}>
            {(["API", "Database", "Redis", "Celery", "Network"] as const).map((s) => {
              const on = typeFilter[s] !== false;
              return (
                <Pressable key={s} onPress={() => toggleTyp(s)} style={[styles.logSevChip, on && styles.logSevChipOn]}>
                  <Text style={[styles.logSevChipText, on && styles.logSevChipTextOn]}>{s}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.filterLabel}>{t("system_health.filter_time", { defaultValue: "Time range" })}</Text>
          <View style={[styles.logToolbar, { flexDirection: rowDir }]}>
            {(["1h", "6h", "24h", "7d"] as const).map((r) => {
              const on = timeRange === r;
              return (
                <Pressable key={r} onPress={() => setTimeRange(r)} style={[styles.logSevChip, on && styles.logSevChipOn]}>
                  <Text style={[styles.logSevChipText, on && styles.logSevChipTextOn]}>{r}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            onPress={() => setShowResolvedIssues((v) => !v)}
            style={[styles.dockChip, showResolvedIssues && styles.dockChipOn, { alignSelf: "flex-start", marginTop: 10 }]}
          >
            <Text style={[styles.dockChipText, showResolvedIssues && styles.dockChipTextOn]}>
              {showResolvedIssues
                ? t("system_health.hide_resolved", { defaultValue: "Hide resolved" })
                : t("system_health.show_resolved", { defaultValue: "Show resolved" })}
            </Text>
          </Pressable>
        </View>
        {alertsPending && issueRowsFiltered.length === 0 ? (
          <ActivityIndicator size="small" color="#38bdf8" style={{ marginVertical: 16 }} />
        ) : null}
        {issueRowsFiltered.length === 0 && !alertsPending ? (
          <View style={styles.alertsEmpty}>
            <MaterialCommunityIcons name="shield-check-outline" size={40} color="#475569" />
            <Text style={styles.alertsEmptyText}>
              {t("system_health.no_alerts", { defaultValue: "No active alerts." })}
            </Text>
          </View>
        ) : null}
        {issueRowsFiltered.length > 0
          ? issueRowsFiltered.map((row, alertIdx) => {
              const { alert } = row;
              const idStr = String(alert.id);
              const isDerived = idStr.startsWith("syshealth-");
              const isClientPulse = idStr.startsWith("client-");
              const isCap = idStr.startsWith("cap-");
              const useServerMutations = row.kind === "server" && !isDerived;
              const highlighted = highlightIds.has(idStr);
              const ignoreRow = () =>
                setIgnoredIds((prev) => {
                  const n = new Set(prev);
                  n.add(idStr);
                  return n;
                });
              return (
                <FadeInViewDelayed key={alert.id} delayMs={280 + Math.min(alertIdx, 12) * 42}>
                  <View style={[styles.alertCard, highlighted && styles.alertCardHighlight]}>
                    <View style={[styles.alertCardTop, { flexDirection: rowDir }]}>
                      <SeverityChip severity={String(alert.severity)} />
                      <Text
                        style={[styles.alertTime, isRTL ? { textAlign: "left" } : { textAlign: "right" }]}
                        numberOfLines={1}
                      >
                        {alert.timestamp}
                      </Text>
                    </View>
                    <Text style={styles.alertKindTag}>{row.kind.toUpperCase()}</Text>
                    <Text style={styles.alertTitle}>{alert.title}</Text>
                    {row.detail ? <Text style={styles.alertDetail}>{row.detail}</Text> : null}
                    {isDerived ? (
                      <Text style={styles.alertHint}>
                        {t("system_health.derived_alert_hint", {
                          defaultValue: "Fix the underlying service; this clears when the next health check passes.",
                        })}
                      </Text>
                    ) : null}
                    {isClientPulse ? (
                      <Text style={styles.alertHint}>
                        {t("system_health.client_alert_hint", {
                          defaultValue: "Clears when the request succeeds (e.g. after token refresh or fixing the API).",
                        })}
                      </Text>
                    ) : null}
                    {isCap ? (
                      <Text style={styles.alertHint}>
                        {t("system_health.captured_event_hint", {
                          defaultValue: "Kept in this session until you tap “Clear session events” (or reload the app).",
                        })}
                      </Text>
                    ) : null}
                    {row.kind === "inc" ? (
                      <Text style={styles.alertHint}>
                        {t("system_health.incident_hint", {
                          defaultValue: "Stored in this device session (AsyncStorage). Resolve or ignore to tidy the list.",
                        })}
                      </Text>
                    ) : null}
                    {row.kind === "agg" ? (
                      <Text style={styles.alertHint}>
                        {t("system_health.agg_hint", {
                          defaultValue: "Aggregated client-side API failures for this app session.",
                        })}
                      </Text>
                    ) : null}
                    <View style={[styles.alertActions, { flexDirection: rowDir }]}>
                      {row.payload ? (
                        <Button
                          title={t("system_health.details", { defaultValue: "Details" })}
                          variant="outline"
                          size="sm"
                          onPress={() => {
                            setDetailPayload(row.payload!);
                            setDetailOpen(true);
                          }}
                        />
                      ) : null}
                      {!isDerived ? (
                        <Button title={t("system_health.ignore", { defaultValue: "Ignore" })} variant="outline" size="sm" onPress={ignoreRow} />
                      ) : null}
                      {useServerMutations ? (
                        <>
                          {!alert.acknowledged && (
                            <Button
                              title={t("system_health.acknowledge", { defaultValue: "Ack" })}
                              variant="outline"
                              size="sm"
                              onPress={() => acknowledgeMutation.mutate(alert.id)}
                            />
                          )}
                          <Button
                            title={t("system_health.resolve", { defaultValue: "Resolve" })}
                            variant="outline"
                            size="sm"
                            onPress={() => resolveMutation.mutate(alert.id)}
                          />
                        </>
                      ) : null}
                      {row.kind === "inc" ? (
                        <Button
                          title={t("system_health.resolve", { defaultValue: "Resolve" })}
                          variant="outline"
                          size="sm"
                          onPress={() => resolveIncidentStore(alert.id)}
                        />
                      ) : null}
                      {row.kind === "cap" ? (
                        <Button
                          title={t("system_health.resolve", { defaultValue: "Resolve" })}
                          variant="outline"
                          size="sm"
                          onPress={() => removeCapturedById(alert.id)}
                        />
                      ) : null}
                    </View>
                  </View>
                </FadeInViewDelayed>
              );
            })
          : null}
      </FadeInViewDelayed>

      <FadeInViewDelayed delayMs={320}>
        <SectionHeader
          eyebrow={t("system_health.perf_eyebrow", { defaultValue: "THROUGHPUT" })}
          title={t("system_health.performance", { defaultValue: "Performance" })}
          subtitle={t("system_health.metrics_demo_note", {
            defaultValue: "Sample series from the server — use as a relative signal, not live APM.",
          })}
        />
        {metricsError ? (
          <InsightBanner
            variant="err"
            title={t("system_health.metrics_unavailable", { defaultValue: "Performance metrics unavailable." })}
            lines={[apiErrorText(metricsErr)]}
          />
        ) : null}
        {!metricsError && metricsLoading ? (
          <ActivityIndicator size="small" color="#38bdf8" style={{ marginVertical: 12 }} />
        ) : null}
        {!metricsError && !metricsLoading && metrics ? (
          <View style={styles.perfPanel}>
            <View style={styles.perfBigRow}>
              <Text style={styles.perfBigLabel}>{t("system_health.db_avg_ms", { defaultValue: "DB avg query (ms)" })}</Text>
              <Text style={styles.perfBigVal}>{String(metrics.database_avg_query_ms)}</Text>
            </View>
            <AnimatedMetricBar
              label={t("system_health.cache_hit_rate", { defaultValue: "Cache hit rate" })}
              percent={(() => {
                const raw = metrics.cache_hit_rate_percent;
                if (typeof raw === "number" && Number.isFinite(raw)) return raw;
                const n = parseFloat(String(raw ?? "").replace(/%/g, ""));
                return Number.isFinite(n) ? n : 0;
              })()}
            />
          </View>
        ) : null}

        <SectionHeader
          eyebrow={t("system_health.logs_eyebrow", { defaultValue: "AUDIT STREAM" })}
          title={t("system_health.error_logs", { defaultValue: "Error logs" })}
          subtitle={t("system_health.logs_console_hint", {
            defaultValue: "Console-style stream — tap a row for full detail.",
          })}
        />
        <View style={styles.logConsole}>
          <View style={[styles.logToolbar, { flexDirection: rowDir }]}>
            {SEVERITIES.map((s) => {
              const active = logSeverity === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => {
                    setLogSeverity(active ? undefined : s);
                    setLogPage(1);
                  }}
                  style={[styles.logSevChip, active && styles.logSevChipOn]}
                >
                  <Text style={[styles.logSevChipText, active && styles.logSevChipTextOn]}>{s}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.logSearchInset}>
            <SearchBar
              value={logSearch}
              onChangeText={(v) => {
                setLogSearch(v);
                setLogPage(1);
              }}
              placeholder={t("system_health.search_logs", { defaultValue: "Search logs..." })}
            />
          </View>
          <View style={[styles.logActions, { flexDirection: rowDir }]}>
            <Button title={t("system_health.export_csv", { defaultValue: "Export CSV" })} variant="outline" size="sm" onPress={handleExportLogs} />
            <Button title={t("system_health.clear_logs", { defaultValue: "Clear logs" })} variant="danger" size="sm" onPress={handleClearLogs} />
          </View>
          {logsError ? (
            <View style={styles.logErrorBox}>
              <Text style={styles.logErrorText}>
                {t("system_health.logs_fetch_failed", { defaultValue: "Could not load system logs." })} {apiErrorText(logsErr)}
              </Text>
            </View>
          ) : null}
          {!logsError && logsLoading ? (
            <ActivityIndicator size="small" color="#22d3ee" style={{ marginVertical: 16 }} />
          ) : null}
          {!logsError && !logsLoading ? (
            <>
              {logs.length === 0 ? (
                <Text style={styles.logEmpty}>{t("system_health.no_logs", { defaultValue: "No logs." })}</Text>
              ) : (
                logs.map((log, idx) => {
                  const sev = String(log.severity).toLowerCase();
                  const stripe =
                    sev === "critical" || sev === "error"
                      ? "#f87171"
                      : sev === "warning"
                        ? "#fbbf24"
                        : "#38bdf8";
                  return (
                    <Pressable
                      key={log.id}
                      onPress={() => setSelectedLog(log)}
                      style={[styles.logRow, idx === logs.length - 1 && styles.logRowLast]}
                    >
                      <View style={[styles.logStripe, { backgroundColor: stripe }]} />
                      <View style={styles.logRowBody}>
                        <Text style={styles.logMsg} numberOfLines={2}>
                          {log.message}
                        </Text>
                        <Text style={styles.logMeta}>
                          {log.timestamp} · {log.severity} · {log.module}
                        </Text>
                      </View>
                      <MaterialCommunityIcons name="chevron-right" size={18} color="#64748b" />
                    </Pressable>
                  );
                })
              )}
              {logsData && (logsData.next || logsData.previous) ? (
                <View style={[styles.pagination, { flexDirection: rowDir }]}>
                  <Button
                    title={t("common.previous", { defaultValue: "Previous" })}
                    variant="outline"
                    size="sm"
                    onPress={() => setLogPage((p) => Math.max(1, p - 1))}
                    disabled={!logsData.previous}
                  />
                  <Text style={styles.paginationText}>
                    {logPage} / {Math.max(1, Math.ceil((logsData.count ?? 0) / 20))}
                  </Text>
                  <Button
                    title={t("common.next", { defaultValue: "Next" })}
                    variant="outline"
                    size="sm"
                    onPress={() => setLogPage((p) => p + 1)}
                    disabled={!logsData.next}
                  />
                </View>
              ) : null}
            </>
          ) : null}
        </View>
      </FadeInViewDelayed>
    </ScrollView>

    <Modal visible={!!selectedLog} onClose={() => setSelectedLog(null)} title={t("system_health.log_detail", { defaultValue: "Log detail" })}>
      {selectedLog && (
        <View style={styles.logDetail}>
          <Text style={adminStyles.statLabel}>{t("system_health.timestamp", { defaultValue: "Timestamp" })}: {selectedLog.timestamp}</Text>
          <Text style={adminStyles.statLabel}>{t("system_health.severity", { defaultValue: "Severity" })}: {selectedLog.severity}</Text>
          <Text style={adminStyles.statLabel}>{t("system_health.module", { defaultValue: "Module" })}: {selectedLog.module}</Text>
          <Text style={adminStyles.statLabel}>{t("system_health.message", { defaultValue: "Message" })}: {selectedLog.message}</Text>
          {selectedLog.stack_trace && <Text style={[adminStyles.statLabel, { marginTop: 8, fontFamily: monoFont }]}>{selectedLog.stack_trace}</Text>}
          <Button title={t("common.close")} variant="outline" onPress={() => setSelectedLog(null)} style={{ marginTop: 16 }} />
        </View>
      )}
    </Modal>

    <ConfirmDialog
      visible={clearLogsConfirmOpen}
      title={t("system_health.clear_logs_confirm", { defaultValue: "Clear all logs?" })}
      message={t("system_health.clear_logs_message", { defaultValue: "This cannot be undone." })}
      confirmLabel={t("common.delete")}
      onConfirm={confirmClearLogs}
      onCancel={() => setClearLogsConfirmOpen(false)}
      variant="danger"
    />

    {detailOpen ? (
      <ErrorDetailsModal
        visible={detailOpen}
        onClose={() => {
          setDetailOpen(false);
          setDetailPayload(null);
        }}
        payload={detailPayload}
      />
    ) : null}

    <MonitoringToast
      visible={snack.visible}
      message={snack.message}
      isError={snack.isError}
      onDismiss={() => setSnack((s) => ({ ...s, visible: false }))}
    />
    </View>
  );
}

const styles = StyleSheet.create({
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#0a0e18" },
  loadingCard: {
    paddingVertical: 32,
    paddingHorizontal: 40,
    borderRadius: 20,
    backgroundColor: "rgba(15,23,42,0.85)",
    borderWidth: 1,
    borderColor: "rgba(56,189,248,0.25)",
    alignItems: "center",
    gap: 16,
  },
  loadingText: { color: "#94a3b8", fontSize: 14, fontWeight: "600" },
  screenRoot: { flex: 1 },
  opsScreen: { backgroundColor: "#0a0e18" },
  opsScrollContent: { padding: 16, paddingBottom: 36 },
  heroWrap: { marginBottom: 16 },
  heroInner: {
    backgroundColor: "#060a12",
    borderRadius: 22,
    paddingVertical: 24,
    paddingHorizontal: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(56,189,248,0.28)",
  },
  heroGrid: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(56,189,248,0.04)",
  },
  heroScan: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: "rgba(56,189,248,0.35)",
  },
  heroGlowTL: {
    position: "absolute",
    top: -40,
    left: -30,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(56,189,248,0.14)",
  },
  heroGlowBR: {
    position: "absolute",
    bottom: -60,
    right: -30,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: "rgba(99,102,241,0.14)",
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 1,
  },
  heroSignalRow: { gap: 5, marginTop: 14, zIndex: 1 },
  heroSignalBar: {
    width: 5,
    height: 22,
    borderRadius: 2,
    backgroundColor: "#38bdf8",
  },
  heroLivePill: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: "rgba(15,23,42,0.72)",
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.4)",
  },
  heroLiveText: {
    color: "#e2e8f0",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 2.5,
  },
  heroKicker: {
    color: "rgba(148,163,184,0.95)",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 3,
    marginTop: 10,
    zIndex: 1,
  },
  heroTitle: { color: "#f8fafc", fontSize: 28, fontWeight: "800", marginTop: 6, letterSpacing: -0.8, zIndex: 1 },
  heroSubtitle: {
    color: "rgba(226,232,240,0.85)",
    fontSize: 15,
    marginTop: 10,
    lineHeight: 23,
    maxWidth: 540,
    zIndex: 1,
  },
  heroMeta: { color: "rgba(148,163,184,0.92)", fontSize: 12, marginTop: 18, zIndex: 1 },
  heroMetaMono: { fontFamily: monoFont, color: "#7dd3fc" },
  kpiStrip: { gap: 10, marginBottom: 14, flexWrap: "wrap" },
  kpiTile: {
    flex: 1,
    minWidth: 100,
    backgroundColor: "rgba(15,23,42,0.72)",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "rgba(51,65,85,0.65)",
  },
  kpiVal: { color: "#f1f5f9", fontSize: 22, fontWeight: "800" },
  kpiLab: { color: "#64748b", fontSize: 11, fontWeight: "700", marginTop: 4, letterSpacing: 0.5 },
  opsDock: {
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 20,
    alignItems: "center",
  },
  dockChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: "rgba(30,41,59,0.9)",
    borderWidth: 1,
    borderColor: "rgba(71,85,105,0.8)",
  },
  dockChipOn: {
    backgroundColor: "#38bdf8",
    borderColor: "#7dd3fc",
  },
  dockChipText: { color: "#94a3b8", fontSize: 13, fontWeight: "700" },
  dockChipTextOn: { color: "#0f172a" },
  dockIconBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: "rgba(30,41,59,0.95)",
    borderWidth: 1,
    borderColor: "rgba(56,189,248,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  dockGhostBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(100,116,139,0.5)",
  },
  dockGhostText: { color: "#94a3b8", fontSize: 12, fontWeight: "600" },
  opsDockSecond: { marginTop: -4 },
  statsPanel: {
    backgroundColor: "rgba(15,23,42,0.55)",
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "rgba(56,189,248,0.2)",
  },
  statsTitle: { color: "#e2e8f0", fontSize: 14, fontWeight: "800", marginBottom: 8 },
  statsLine: { color: "#94a3b8", fontSize: 12, lineHeight: 18, marginBottom: 6 },
  statsSubtitle: { color: "#64748b", fontSize: 11, fontWeight: "800", marginTop: 10, textTransform: "uppercase" },
  statsMuted: { color: "#475569", fontSize: 12, marginTop: 4 },
  statsBarRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  statsBarLab: { flex: 1, color: "#cbd5e1", fontSize: 11, fontFamily: monoFont },
  statsBarTrack: { width: 72, height: 8, borderRadius: 4, backgroundColor: "rgba(30,41,59,0.95)", overflow: "hidden" },
  statsBarFill: { height: 8, borderRadius: 4, backgroundColor: "#38bdf8" },
  statsBarCnt: { width: 28, color: "#7dd3fc", fontSize: 11, fontWeight: "800", fontFamily: monoFont, textAlign: "right" },
  statsTrend: { color: "#64748b", fontSize: 12, fontStyle: "italic", marginTop: 12 },
  hourStrip: { flexWrap: "nowrap", marginTop: 8, marginBottom: 12, justifyContent: "space-between", gap: 2 },
  hourCell: { alignItems: "center", flex: 1, maxWidth: 32, marginBottom: 4 },
  hourBarTrack: {
    width: 10,
    height: 44,
    borderRadius: 4,
    backgroundColor: "rgba(30,41,59,0.95)",
    overflow: "hidden",
    flexDirection: "column",
    justifyContent: "flex-end",
  },
  hourBarFill: { width: "100%", backgroundColor: "rgba(56,189,248,0.85)", borderRadius: 4 },
  hourLab: { color: "#475569", fontSize: 8, marginTop: 2, fontWeight: "700" },
  pieStrip: {
    height: 14,
    borderRadius: 8,
    overflow: "hidden",
    marginTop: 8,
    marginBottom: 4,
    backgroundColor: "rgba(30,41,59,0.6)",
  },
  pieSeg: { minWidth: 4, height: 14 },
  issueFilters: {
    marginBottom: 16,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "rgba(15,23,42,0.4)",
    borderWidth: 1,
    borderColor: "rgba(51,65,85,0.6)",
  },
  filterLabel: { color: "#64748b", fontSize: 11, fontWeight: "800", marginBottom: 8, marginTop: 4, textTransform: "uppercase" },
  alertCardHighlight: {
    borderColor: "rgba(251,191,36,0.85)",
    borderWidth: 2,
    backgroundColor: "rgba(245,158,11,0.06)",
  },
  alertKindTag: { color: "#64748b", fontSize: 10, fontWeight: "800", letterSpacing: 1, marginBottom: 6 },
  sectionHead: { marginBottom: 14, marginTop: 6 },
  sectionEyebrow: {
    color: "#38bdf8",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 2.4,
    marginBottom: 6,
  },
  sectionTitleMain: { color: "#f1f5f9", fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
  sectionSubtitle: { color: "#64748b", fontSize: 13, marginTop: 6, lineHeight: 19 },
  sectionAccentRule: {
    marginTop: 12,
    height: 3,
    width: 48,
    borderRadius: 2,
    backgroundColor: "rgba(56,189,248,0.85)",
  },
  insightBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  insightIcon: { marginTop: 2 },
  insightTitle: { color: "#f8fafc", fontSize: 14, fontWeight: "700", lineHeight: 20 },
  insightLine: { color: "rgba(226,232,240,0.82)", fontSize: 13, marginTop: 6, lineHeight: 19 },
  bannerStack: { gap: 0 },
  pulseDotWrap: { width: 22, height: 22, alignItems: "center", justifyContent: "center", marginStart: 4 },
  pulseRing: {
    position: "absolute",
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
  },
  pulseCore: { width: 8, height: 8, borderRadius: 4 },
  toastOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingBottom: Platform.OS === "web" ? 20 : 28,
    zIndex: 50,
    alignItems: "center",
  },
  toastBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    maxWidth: 560,
    width: "100%",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: "#0b1220",
    borderLeftWidth: 4,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
      },
      android: { elevation: 8 },
      default: { boxShadow: "0 12px 40px rgba(0,0,0,0.35)" } as any,
    }),
  },
  toastText: { flex: 1, color: "#f1f5f9", fontSize: 14, lineHeight: 20 },
  toastDismiss: { color: "#38bdf8", fontWeight: "700", fontSize: 14 },
  cardRow: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 14 },
  opsMetricCard: {
    flex: 1,
    padding: 14,
    borderRadius: 18,
    backgroundColor: "rgba(15,23,42,0.55)",
    borderWidth: 1,
    borderColor: "rgba(51,65,85,0.85)",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.2,
        shadowRadius: 20,
      },
      android: { elevation: 3 },
      default: { boxShadow: "0 8px 32px rgba(0,0,0,0.35)" } as any,
    }),
  },
  opsMetricHeader: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  opsIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(15,23,42,0.6)",
  },
  opsMetricTitle: { flex: 1, marginHorizontal: 10, color: "#f1f5f9", fontSize: 15, fontWeight: "800" },
  opsMetricRow: { marginTop: 8 },
  opsMetricLabel: { color: "#64748b", fontSize: 11, fontWeight: "700", letterSpacing: 0.3, textTransform: "uppercase" },
  opsMetricValue: { color: "#e2e8f0", fontSize: 14, fontWeight: "600", marginTop: 3, fontFamily: monoFont },
  opsMetricFoot: {
    marginTop: 10,
    fontSize: 11,
    lineHeight: 16,
    fontStyle: "italic",
    color: "#64748b",
  },
  statusHeaderRTL: { flexDirection: "row-reverse" },
  metricBarBlock: { marginTop: 16 },
  metricBarHead: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  metricBarLabel: { color: "#94a3b8", fontSize: 12, fontWeight: "700" },
  metricBarPct: { color: "#38bdf8", fontSize: 13, fontWeight: "800", fontFamily: monoFont },
  metricBarTrack: {
    height: 10,
    borderRadius: 6,
    backgroundColor: "rgba(30,41,59,0.9)",
    overflow: "hidden",
  },
  metricBarFill: {
    height: 10,
    borderRadius: 6,
    backgroundColor: "#22d3ee",
  },
  severityChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  severityChipText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase" },
  alertsEmpty: {
    alignItems: "center",
    paddingVertical: 28,
    marginBottom: 8,
    backgroundColor: "rgba(15,23,42,0.4)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(51,65,85,0.5)",
  },
  alertsEmptyText: { color: "#64748b", marginTop: 10, fontSize: 14, fontWeight: "600" },
  alertCard: {
    backgroundColor: "rgba(15,23,42,0.65)",
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(71,85,105,0.65)",
  },
  alertCardTop: { alignItems: "center", justifyContent: "space-between", marginBottom: 10, gap: 8 },
  alertTime: { flex: 1, color: "#64748b", fontSize: 12, fontFamily: monoFont, textAlign: "right" },
  alertTitle: { color: "#f1f5f9", fontSize: 15, fontWeight: "700", lineHeight: 21 },
  alertDetail: { color: "#fca5a5", fontSize: 13, marginTop: 8, lineHeight: 19 },
  alertHint: { color: "#64748b", fontSize: 12, marginTop: 10, fontStyle: "italic", lineHeight: 17 },
  alertActions: { gap: 8, marginTop: 14, flexWrap: "wrap" },
  perfPanel: {
    backgroundColor: "rgba(15,23,42,0.55)",
    borderRadius: 18,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "rgba(56,189,248,0.15)",
  },
  perfBigRow: { marginBottom: 8 },
  perfBigLabel: { color: "#64748b", fontSize: 11, fontWeight: "800", letterSpacing: 1.2 },
  perfBigVal: { color: "#f8fafc", fontSize: 36, fontWeight: "800", fontFamily: monoFont, marginTop: 4 },
  logConsole: {
    backgroundColor: "#05080f",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(56,189,248,0.2)",
    overflow: "hidden",
    marginBottom: 8,
  },
  logToolbar: { flexWrap: "wrap", gap: 8, padding: 12, borderBottomWidth: 1, borderBottomColor: "rgba(30,41,59,0.95)" },
  logSevChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: "rgba(30,41,59,0.9)",
    borderWidth: 1,
    borderColor: "rgba(71,85,105,0.8)",
  },
  logSevChipOn: {
    backgroundColor: "rgba(56,189,248,0.18)",
    borderColor: "#38bdf8",
  },
  logSevChipText: { color: "#94a3b8", fontSize: 11, fontWeight: "800", textTransform: "uppercase" },
  logSevChipTextOn: { color: "#7dd3fc" },
  logSearchInset: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 },
  logActions: { gap: 10, paddingHorizontal: 12, paddingBottom: 12, flexWrap: "wrap" },
  logErrorBox: { padding: 14 },
  logErrorText: { color: "#fca5a5", fontSize: 13 },
  logEmpty: { color: "#475569", fontSize: 13, padding: 20, fontFamily: monoFont },
  logRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingEnd: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(30,41,59,0.95)",
  },
  logRowLast: { borderBottomWidth: 0 },
  logStripe: { width: 4, alignSelf: "stretch", marginEnd: 12, borderRadius: 2, minHeight: 40 },
  logRowBody: { flex: 1 },
  logMsg: { color: "#e2e8f0", fontSize: 13, fontFamily: monoFont, lineHeight: 18 },
  logMeta: { color: "#64748b", fontSize: 11, marginTop: 6, fontFamily: monoFont },
  pagination: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: "rgba(30,41,59,0.95)",
  },
  paginationText: { color: "#94a3b8", fontSize: 13, fontWeight: "700", fontFamily: monoFont },
  logDetail: { paddingVertical: 8 },
});
