/**
 * Session incidents from client-side monitoring (Zustand + AsyncStorage).
 * Keeps last 100 in memory; persists up to 50; prunes entries older than 24h.
 */
import { Platform } from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

import { shouldSkipMonitoringLog } from "@/services/monitoring.service";
import { parseAxiosError, formatResponseBodyForDisplay } from "@/utils/errorParser";

export type IncidentType = "API" | "Database" | "Redis" | "Celery" | "Network";

export type IncidentDetailPayload = {
  url: string;
  method: string;
  status: number | null;
  responseBody: string;
  requestHeaders: Record<string, string>;
  timestamp: string;
  userAgent: string;
};

export type Incident = {
  id: string;
  type: IncidentType;
  endpoint: string;
  status: number | null;
  message: string;
  timestamp: string;
  resolved: boolean;
  /** Optional rich payload for the error details modal */
  detail?: IncidentDetailPayload;
};

const STORAGE_KEY = "skyline-incidents-v1";
const MAX_MEMORY = 100;
const MAX_PERSIST = 50;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function nowIso() {
  return new Date().toISOString();
}

function pruneExpired(incidents: Incident[]): Incident[] {
  const cutoff = Date.now() - MAX_AGE_MS;
  return incidents.filter((i) => {
    const t = Date.parse(i.timestamp);
    return Number.isFinite(t) && t >= cutoff;
  });
}

function inferIncidentType(path: string, status: number | null, code?: string): IncidentType {
  const p = path.toLowerCase();
  if (!status && (code === "ECONNABORTED" || code === "ERR_NETWORK")) return "Network";
  if (p.includes("redis") || p.includes("cache")) return "Redis";
  if (p.includes("celery") || p.includes("task")) return "Celery";
  if (p.includes("database") || p.includes("db/")) return "Database";
  return "API";
}

function sanitizeHeaders(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object") return out;
  const skip = new Set(["authorization", "cookie", "set-cookie"]);
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (skip.has(k.toLowerCase())) {
      out[k] = "[redacted]";
    } else if (v == null) {
      out[k] = "";
    } else if (typeof v === "object") {
      try {
        out[k] = JSON.stringify(v);
      } catch {
        out[k] = String(v);
      }
    } else {
      out[k] = String(v);
    }
  }
  return out;
}

function buildDetailPayload(error: import("axios").AxiosError): IncidentDetailPayload | undefined {
  const cfg = error.config;
  if (!cfg) return undefined;
  const url = `${cfg.baseURL || ""}${cfg.url || ""}` || String(cfg.url || "");
  const method = (cfg.method || "GET").toUpperCase();
  const status = error.response?.status ?? null;
  const data = error.response?.data;
  const ua =
    Platform.OS === "web" && typeof navigator !== "undefined"
      ? navigator.userAgent || "web"
      : `React Native / ${Platform.OS}`;
  return {
    url,
    method,
    status,
    responseBody: data !== undefined ? formatResponseBodyForDisplay(data, 8000) : "",
    requestHeaders: sanitizeHeaders(cfg.headers as Record<string, unknown>),
    timestamp: nowIso(),
    userAgent: ua,
  };
}

export type IncidentState = {
  incidents: Incident[];
  addIncident: (incident: Omit<Incident, "id" | "resolved"> & { id?: string; resolved?: boolean }) => void;
  resolveIncident: (id: string) => void;
  acknowledgeIncident: (id: string) => void;
  clearResolved: () => void;
  clearAll: () => void;
  getUnresolvedIncidents: () => Incident[];
  getIncidentsByType: (type: IncidentType) => Incident[];
  ingestAxiosFailure: (error: unknown) => void;
};

function trimToMax(incidents: Incident[]): Incident[] {
  return incidents.slice(-MAX_MEMORY);
}

export const useIncidentStore = create<IncidentState>()(
  persist(
    (set, get) => ({
      incidents: [],

      addIncident: (incident) => {
        const id = incident.id ?? `inc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const row: Incident = {
          id,
          type: incident.type,
          endpoint: incident.endpoint,
          status: incident.status,
          message: incident.message,
          timestamp: incident.timestamp,
          resolved: incident.resolved ?? false,
          detail: incident.detail,
        };
        set((s) => {
          let next = pruneExpired([...s.incidents, row]);
          next = trimToMax(next);
          return { incidents: next };
        });
      },

      resolveIncident: (id) => {
        set((s) => ({
          incidents: s.incidents.map((i) => (i.id === id ? { ...i, resolved: true } : i)),
        }));
      },

      acknowledgeIncident: (id) => {
        get().resolveIncident(id);
      },

      clearResolved: () => {
        set((s) => ({ incidents: s.incidents.filter((i) => !i.resolved) }));
      },

      clearAll: () => set({ incidents: [] }),

      getUnresolvedIncidents: () => get().incidents.filter((i) => !i.resolved),

      getIncidentsByType: (type) => get().incidents.filter((i) => i.type === type),

      ingestAxiosFailure: (error) => {
        try {
          if (!axios.isAxiosError(error)) return;
          const cfg = error.config;
          if (!cfg) return;
          if (shouldSkipMonitoringLog(error, cfg as { method?: string; url?: string; baseURL?: string })) return;

          const parsed = parseAxiosError(error);
          const fullUrl = `${cfg.baseURL || ""}${cfg.url || ""}` || cfg.url || "";
          const path = fullUrl.split("?")[0] || fullUrl;
          const type = inferIncidentType(path, parsed.status, error.code);
          const sevStatus = parsed.status;
          const detail = buildDetailPayload(error);

          get().addIncident({
            type,
            endpoint: path,
            status: sevStatus,
            message: parsed.userMessage,
            timestamp: nowIso(),
            resolved: false,
            detail,
          });
        } catch {
          /* never throw from monitoring */
        }
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        incidents: pruneExpired(s.incidents).slice(-MAX_PERSIST),
      }),
      merge: (persisted, current) => {
        const p = persisted as Partial<Pick<IncidentState, "incidents">> | undefined;
        const merged = { ...current, ...p };
        merged.incidents = trimToMax(pruneExpired(merged.incidents ?? []));
        return merged as IncidentState;
      },
    }
  )
);
