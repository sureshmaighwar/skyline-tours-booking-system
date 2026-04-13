/**
 * Client-side API failure aggregation (in-memory, session).
 * Debounced to avoid flooding when many requests fail at once.
 */
import axios from "axios";

import { parseAxiosError } from "@/utils/errorParser";

export type FailureCategory = "401" | "403" | "404" | "500" | "timeout" | "network" | "other";

export type ApiFailureSample = {
  at: string;
  status: number | null;
  message: string;
  userId?: string | null;
};

export type AggregatedFailure = {
  endpointKey: string;
  method: string;
  url: string;
  category: FailureCategory;
  count: number;
  firstAt: string;
  lastAt: string;
  lastMessage: string;
  samples: ApiFailureSample[];
};

const buckets = new Map<string, AggregatedFailure>();
const RING_SAMPLES = 5;
const MAX_BUCKETS = 200;

const listeners = new Set<() => void>();

export function subscribeMonitoring(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emitMonitoringUpdate() {
  for (const l of listeners) {
    try {
      l();
    } catch {
      /* ignore */
    }
  }
}

/** Timestamps of log calls in the last second (debounce ~10/s). */
const logWindowMs: number[] = [];

function categoryFromError(error: unknown): FailureCategory {
  if (!axios.isAxiosError(error)) return "other";
  if (!error.response) {
    const c = error.code;
    if (c === "ECONNABORTED" || error.message?.toLowerCase().includes("timeout")) return "timeout";
    return "network";
  }
  const s = error.response.status;
  if (s === 401) return "401";
  if (s === 403) return "403";
  if (s === 404) return "404";
  if (s >= 500) return "500";
  return "other";
}

function allowLog(): boolean {
  const now = Date.now();
  while (logWindowMs.length && now - logWindowMs[0]! > 1000) logWindowMs.shift();
  if (logWindowMs.length >= 10) return false;
  logWindowMs.push(now);
  return true;
}

let getUserIdForMonitoring: () => string | null = () => null;

export function setMonitoringUserIdGetter(fn: () => string | null) {
  getUserIdForMonitoring = fn;
}

export function getMonitoringUserId(): string | null {
  try {
    return getUserIdForMonitoring();
  } catch {
    return null;
  }
}

function normalizeUrl(url: string): string {
  try {
    if (url.startsWith("http")) {
      const u = new URL(url);
      return u.pathname + u.search;
    }
  } catch {
    /* ignore */
  }
  return url.split("?")[0] ?? url;
}

function bucketKey(method: string, url: string, category: FailureCategory): string {
  return `${method.toUpperCase()} ${normalizeUrl(url)}|${category}`;
}

/**
 * Returns true if this failure should not be recorded (expected guest / optional calls).
 */
export function shouldSkipMonitoringLog(error: unknown, config?: { method?: string; url?: string; baseURL?: string }): boolean {
  if (!axios.isAxiosError(error)) return false;
  const status = error.response?.status;
  const rel = config?.url ? `${config.baseURL || ""}${config.url}` : error.config?.url || "";
  const full = error.config?.baseURL && error.config?.url ? `${error.config.baseURL}${error.config.url}` : rel;
  const path = normalizeUrl(full).toLowerCase();

  if (status === 404 && path.includes("/auth/profile/")) return true;
  return false;
}

export function recordApiFailureFromAxios(error: unknown): void {
  if (!allowLog()) return;
  if (!axios.isAxiosError(error)) return;
  const cfg = error.config;
  if (!cfg) return;
  if (shouldSkipMonitoringLog(error, cfg as any)) return;

  const method = (cfg.method || "get").toUpperCase();
  const url = `${cfg.baseURL || ""}${cfg.url || ""}` || cfg.url || "";
  const category = categoryFromError(error);
  const parsed = parseAxiosError(error);
  const key = bucketKey(method, url, category);
  const now = new Date().toISOString();
  const sample: ApiFailureSample = {
    at: now,
    status: parsed.status,
    message: parsed.userMessage,
    userId: getMonitoringUserId(),
  };

  const existing = buckets.get(key);
  if (existing) {
    existing.count += 1;
    existing.lastAt = now;
    existing.lastMessage = parsed.userMessage;
    existing.samples = [sample, ...existing.samples].slice(0, RING_SAMPLES);
  } else {
    if (buckets.size >= MAX_BUCKETS) {
      const firstKey = buckets.keys().next().value as string | undefined;
      if (firstKey) buckets.delete(firstKey);
    }
    buckets.set(key, {
      endpointKey: key,
      method,
      url: normalizeUrl(url),
      category,
      count: 1,
      firstAt: now,
      lastAt: now,
      lastMessage: parsed.userMessage,
      samples: [sample],
    });
  }
  emitMonitoringUpdate();
}

export function getAggregatedFailures(): AggregatedFailure[] {
  return Array.from(buckets.values()).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

export function getFailureCount(): number {
  let n = 0;
  for (const b of buckets.values()) n += b.count;
  return n;
}

export function clearFailures(): void {
  buckets.clear();
  emitMonitoringUpdate();
}

export function getTopFailingEndpoints(limit = 5): AggregatedFailure[] {
  return [...buckets.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}
