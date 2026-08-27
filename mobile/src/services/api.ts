import { Platform } from "react-native";

import axios, { AxiosError, AxiosHeaders, InternalAxiosRequestConfig } from "axios";
import * as SecureStore from "expo-secure-store";

import {
  AUTH_PERSIST_STORAGE_KEY,
  REFRESH_TOKEN_KEY,
  TOKEN_KEY,
} from "@/constants/authStorageKeys";
import { recordApiFailureFromAxios } from "@/services/monitoring.service";
import { useIncidentStore } from "@/store/incidentStore";
import { getErrorMessage } from "@/utils/errorHandler";

export { REFRESH_TOKEN_KEY, TOKEN_KEY } from "@/constants/authStorageKeys";

/**
 * Axios base URL from Expo env (must include `/api` if your Django routes live under `/api/`).
 * @example EXPO_PUBLIC_API_URL=http://localhost:8000/api
 *
 * **Production web:** If the bundle was built with a localhost API URL but the site is opened on a
 * real host (e.g. staylinebooking.com), the browser cannot reach `localhost` — use same-origin `/api`.
 * If the env API host is not the page host (VPS hostname, api.*, LAN IP, or http on an https site),
 * the browser also cannot use it reliably — always use same-origin `/api` (Nginx should proxy `/api/`).
 */
const FALLBACK_LOCAL_API = "http://localhost:8000/api";

/** True when SPA hostname and API hostname differ only by leading `www.` */
function hostsDifferOnlyByWww(a: string, b: string): boolean {
  const na = a.replace(/^www\./i, "");
  const nb = b.replace(/^www\./i, "");
  return na === nb;
}

/** RFC1918 / local hostnames baked into EXPO_PUBLIC_API_URL are unreachable from visitors' browsers. */
function hostnameUnreachableFromPublicWeb(hostname: string): boolean {
  const h = (hostname || "").toLowerCase();
  if (!h) return false;
  if (h === "localhost" || h.endsWith(".local")) return true;
  if (/^10\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  return false;
}

export function getApiBaseUrlResolved(): string {
  const raw = (process.env.EXPO_PUBLIC_API_URL || "").trim().replace(/\/+$/, "");
  if (Platform.OS === "web" && typeof window !== "undefined" && window.location?.hostname) {
    const host = window.location.hostname;
    const isLocalHost = host === "localhost" || host === "127.0.0.1";
    const envPointsToLoopback = !raw || /localhost|127\.0\.0\.1/i.test(raw);
    const pageOrigin = window.location.origin.replace(/\/+$/, "");
    if (!isLocalHost && envPointsToLoopback) {
      return `${pageOrigin}/api`;
    }
    if (!isLocalHost && raw) {
      try {
        const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
        const u = new URL(normalized);
        if (hostnameUnreachableFromPublicWeb(u.hostname)) {
          return `${pageOrigin}/api`;
        }
        if (window.location.protocol === "https:" && u.protocol === "http:") {
          return `${pageOrigin}/api`;
        }
        if (
          u.hostname &&
          u.hostname !== host &&
          !hostsDifferOnlyByWww(u.hostname, host)
        ) {
          return `${pageOrigin}/api`;
        }
      } catch {
        /* ignore malformed EXPO_PUBLIC_API_URL */
      }
    }
  }
  return (raw || FALLBACK_LOCAL_API).replace(/\/+$/, "") || FALLBACK_LOCAL_API;
}

/** @deprecated Prefer getApiBaseUrlResolved() at runtime — import-time value can be wrong on production web. */
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || FALLBACK_LOCAL_API).replace(/\/+$/, "") || FALLBACK_LOCAL_API;

/**
 * How many ms before access JWT `exp` to call `POST /auth/token/refresh/`.
 * Backend uses 15m access lifetime (`SIMPLE_JWT`); 90s early avoids expiry 401s during foreground use.
 */
export const PROACTIVE_REFRESH_BEFORE_EXP_MS = 90_000;

/** If refresh JWT has `exp`, do not start timer-based refresh when it expires within this window. */
const REFRESH_TOKEN_MIN_REMAINING_MS = 120_000;

let proactiveScheduleGeneration = 0;

function decodeJwtExpSec(accessToken: string): number | null {
  try {
    const segment = accessToken.trim().split(".")[1];
    if (!segment) return null;
    const b64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const pad = (4 - (b64.length % 4)) % 4;
    const padded = b64 + (pad ? "=".repeat(pad) : "");
    const atobFn = globalThis.atob;
    if (typeof atobFn !== "function") return null;
    const json = atobFn(padded);
    const payload = JSON.parse(json) as { exp?: number };
    return typeof payload.exp === "number" ? payload.exp : null;
  } catch {
    return null;
  }
}

let proactiveRefreshTimer: ReturnType<typeof setTimeout> | null = null;

export function clearProactiveRefreshSchedule(): void {
  if (proactiveRefreshTimer != null) {
    clearTimeout(proactiveRefreshTimer);
    proactiveRefreshTimer = null;
  }
  proactiveScheduleGeneration += 1;
}

async function getStoredRefreshTokenAsync(): Promise<string | null> {
  if (Platform.OS === "web") {
    return typeof localStorage !== "undefined" ? localStorage.getItem(REFRESH_TOKEN_KEY) : null;
  }
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

function isRefreshTokenHealthy(refresh: string | null | undefined): boolean {
  const s = refresh?.trim();
  if (!s) return false;
  const expSec = decodeJwtExpSec(s);
  if (expSec == null) return true;
  return expSec * 1000 > Date.now() + REFRESH_TOKEN_MIN_REMAINING_MS;
}

export function scheduleProactiveAccessRefresh(accessToken: string | null | undefined): void {
  clearProactiveRefreshSchedule();
  if (!accessToken) return;
  const expSec = decodeJwtExpSec(accessToken);
  if (expSec == null) return;

  const workGen = proactiveScheduleGeneration;

  void (async () => {
    const refresh = await getStoredRefreshTokenAsync();
    if (workGen !== proactiveScheduleGeneration) return;
    if (!isRefreshTokenHealthy(refresh)) return;

    const expMs = expSec * 1000;
    const now = Date.now();
    const msUntilFire = expMs - now - PROACTIVE_REFRESH_BEFORE_EXP_MS;
    const delay = msUntilFire > 0 ? msUntilFire : 1_000;

    if (workGen !== proactiveScheduleGeneration) return;
    proactiveRefreshTimer = setTimeout(() => {
      proactiveRefreshTimer = null;
      void refreshAccessTokenOnce();
    }, delay);
  })();
}

function readPersistedAccessTokenFromZustandWeb(): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(AUTH_PERSIST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      state?: { token?: string | null };
      token?: string | null;
    };
    const fromState = parsed?.state?.token;
    if (typeof fromState === "string" && fromState.length > 0) return fromState;
    const flat = parsed?.token;
    return typeof flat === "string" && flat.length > 0 ? flat : null;
  } catch {
    return null;
  }
}

export function syncPersistedTokenToDedicatedKey(): void {
  if (typeof localStorage === "undefined") return;
  try {
    const existing = localStorage.getItem(TOKEN_KEY);
    if (existing && existing.trim().length > 0) return;
    const t = readPersistedAccessTokenFromZustandWeb();
    if (t && t.length > 0) localStorage.setItem(TOKEN_KEY, t);
  } catch {
    /* ignore */
  }
}

function resolveWebAccessTokenForRequest(): string | null {
  syncPersistedTokenToDedicatedKey();
  const dedicated = localStorage.getItem(TOKEN_KEY);
  if (dedicated && dedicated.length > 0) return dedicated;
  return readPersistedAccessTokenFromZustandWeb();
}

export async function rescheduleProactiveRefreshFromStorage(): Promise<void> {
  try {
    let t: string | null = null;
    if (Platform.OS === "web") {
      t =
        typeof localStorage !== "undefined"
          ? resolveWebAccessTokenForRequest()
          : null;
    } else {
      t = await SecureStore.getItemAsync(TOKEN_KEY);
    }
    scheduleProactiveAccessRefresh(t);
  } catch {
    clearProactiveRefreshSchedule();
  }
}

function randomRequestId(): string {
  try {
    const c = globalThis.crypto;
    if (c?.randomUUID) return c.randomUUID();
  } catch {
    /* fall through */
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

export interface StaylineAxiosRequestConfig extends InternalAxiosRequestConfig {
  skipAuth?: boolean;
}

/** Default axios timeout (ms). Admin routes use a higher limit — see request interceptor. */
export const DEFAULT_API_TIMEOUT_MS = 20_000;
/**
 * Admin dashboard fires several parallel GETs; Django dev server handles them sequentially,
 * so later requests can wait longer than DEFAULT_API_TIMEOUT_MS. Production ASGI/WSGI is fine;
 * this mainly avoids false timeouts in local dev.
 */
const ADMIN_API_TIMEOUT_MS = 60_000;
/** OAuth POSTs run social-auth + pipeline + JWT; Redis/cache issues can push past 20s. */
const OAUTH_API_TIMEOUT_MS = 90_000;

export const api = axios.create({
  baseURL: getApiBaseUrlResolved(),
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
  timeout: DEFAULT_API_TIMEOUT_MS,
});

function getWebCsrfToken(): string | null {
  if (Platform.OS !== "web" || typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

// Request: JWT (unless skipAuth), optional CSRF (web), trace id for backend logs
api.interceptors.request.use(
  async (config: StaylineAxiosRequestConfig) => {
    config.baseURL = getApiBaseUrlResolved();
    const path = String(config.url ?? "");
    const method = String(config.method ?? "get").toLowerCase();
    // Refresh can wait on DB/Redis in dev; default 20s was aborting sessions while the server still worked.
    if (method === "post" && path.includes("token/refresh")) {
      config.timeout = OAUTH_API_TIMEOUT_MS;
    } else if (path.includes("/admin/")) {
      config.timeout = ADMIN_API_TIMEOUT_MS;
    } else if (path.includes("/auth/google/") || path.includes("/auth/facebook/")) {
      config.timeout = OAUTH_API_TIMEOUT_MS;
    } else {
      const rel = path.replace(/^\//, "");
      if (
        rel.startsWith("rooms") &&
        String(config.method ?? "get").toLowerCase() === "get"
      ) {
        config.timeout = ADMIN_API_TIMEOUT_MS;
      }
    }
    if (config.data instanceof FormData) {
      delete config.headers["Content-Type"];
    }
    const rid = randomRequestId();
    const h = AxiosHeaders.from(config.headers ?? {});
    if (!h.get("X-Request-ID")) {
      h.set("X-Request-ID", rid);
    }
    config.headers = h;

    if (config.skipAuth) {
      const hx = AxiosHeaders.from(config.headers ?? {});
      hx.delete("Authorization");
      hx.delete("authorization");
      config.headers = hx;
      const csrf = getWebCsrfToken();
      if (csrf) {
        config.headers["X-CSRFToken"] = csrf;
      }
      return config;
    }
    if (Platform.OS !== "web") {
      try {
        const token = await SecureStore.getItemAsync(TOKEN_KEY);
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      } catch (error) {
        if (__DEV__) {
          console.error("Error fetching token from SecureStore", error);
        }
      }
    } else {
      const token = resolveWebAccessTokenForRequest();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    const csrf = getWebCsrfToken();
    if (csrf) {
      config.headers["X-CSRFToken"] = csrf;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

let onAuthCleared: (() => void) | null = null;
export function setOnAuthCleared(cb: () => void) {
  onAuthCleared = cb;
}

let onAccessTokenRefreshed: ((access: string) => void) | null = null;
export function setOnAccessTokenRefreshed(cb: (access: string) => void) {
  onAccessTokenRefreshed = cb;
}

let accessTokenFromStore: (() => string | null) | null = null;
export function setAccessTokenFromStore(getter: (() => string | null) | null) {
  accessTokenFromStore = getter;
}

let refreshAccessPromise: Promise<string | null> | null = null;

async function refreshAccessTokenOnce(): Promise<string | null> {
  if (refreshAccessPromise) return refreshAccessPromise;

  refreshAccessPromise = (async () => {
    try {
      let refreshToken: string | null = null;
      if (Platform.OS !== "web") {
        refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
      } else {
        refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
      }
      if (!refreshToken) {
        clearProactiveRefreshSchedule();
        if (Platform.OS !== "web") {
          try {
            await SecureStore.deleteItemAsync(TOKEN_KEY);
          } catch {
            /* ignore */
          }
        } else {
          localStorage.removeItem(TOKEN_KEY);
        }
        delete api.defaults.headers.common.Authorization;
        try {
          onAuthCleared?.();
        } catch {
          /* ignore */
        }
        return null;
      }

      // Use shared client + skipAuth so we do not attach a stale access token; headers match other API calls (e.g. X-Request-ID).
      const response = await api.post<{ access?: string; refresh?: string }>(
        "/auth/token/refresh/",
        { refresh: refreshToken },
        { skipAuth: true } as StaylineAxiosRequestConfig
      );
      const data = response.data as { access?: string; refresh?: string };
      const newAccessToken = data.access;
      if (!newAccessToken || typeof newAccessToken !== "string") {
        throw new Error("invalid_token_refresh_response");
      }
      const newRefresh = typeof data.refresh === "string" ? data.refresh : null;
      if (Platform.OS !== "web") {
        await SecureStore.setItemAsync(TOKEN_KEY, newAccessToken);
        if (newRefresh) {
          await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, newRefresh);
        }
      } else {
        localStorage.setItem(TOKEN_KEY, newAccessToken);
        if (newRefresh) {
          localStorage.setItem(REFRESH_TOKEN_KEY, newRefresh);
        }
      }
      try {
        onAccessTokenRefreshed?.(newAccessToken);
      } catch {
        /* ignore */
      }
      api.defaults.headers.common.Authorization = `Bearer ${newAccessToken}`;
      scheduleProactiveAccessRefresh(newAccessToken);
      return newAccessToken;
    } catch {
      clearProactiveRefreshSchedule();
      if (Platform.OS !== "web") {
        await SecureStore.deleteItemAsync(TOKEN_KEY);
        await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
      } else {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_TOKEN_KEY);
      }
      delete api.defaults.headers.common.Authorization;
      try {
        onAuthCleared?.();
      } catch {
        /* ignore */
      }
      return null;
    } finally {
      refreshAccessPromise = null;
    }
  })();

  return refreshAccessPromise;
}

export async function refreshSessionAccessToken(): Promise<string | null> {
  return refreshAccessTokenOnce();
}

const PRIME_REFRESH_WITHIN_MS = 120_000;

export async function primeAuthSession(): Promise<void> {
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      syncPersistedTokenToDedicatedKey();
    }
    const refresh = await getStoredRefreshTokenAsync();
    const memRaw = accessTokenFromStore?.() ?? null;
    const memTok = memRaw && memRaw.trim().length > 0 ? memRaw : null;
    let access: string | null = memTok;
    if (Platform.OS === "web") {
      access = memTok ?? resolveWebAccessTokenForRequest();
    } else if (!access) {
      try {
        access = await SecureStore.getItemAsync(TOKEN_KEY);
      } catch {
        access = null;
      }
    }

    if (!refresh) {
      if (access) {
        api.defaults.headers.common.Authorization = `Bearer ${access}`;
        scheduleProactiveAccessRefresh(access);
      }
      return;
    }

    const expSec = access ? decodeJwtExpSec(access) : null;
    const needRefresh =
      !access ||
      expSec == null ||
      expSec * 1000 < Date.now() + PRIME_REFRESH_WITHIN_MS;

    if (needRefresh && isRefreshTokenHealthy(refresh)) {
      const newAccess = await refreshAccessTokenOnce();
      if (newAccess) return;
      return;
    }

    if (access) {
      api.defaults.headers.common.Authorization = `Bearer ${access}`;
      scheduleProactiveAccessRefresh(access);
    }
  } catch {
    /* non-fatal */
  }
}

function setAuthorizationHeader(
  config: StaylineAxiosRequestConfig,
  token: string
): void {
  const h = config.headers;
  if (
    h &&
    typeof (h as { set?: (k: string, v: string) => void }).set === "function"
  ) {
    (h as { set: (k: string, v: string) => void }).set(
      "Authorization",
      `Bearer ${token}`
    );
  } else {
    config.headers = {
      ...config.headers,
      Authorization: `Bearer ${token}`,
    } as typeof config.headers;
  }
}

const MAX_AUTH_RETRIES = 2;

type QueuedRetry = {
  resolve: (v: unknown) => void;
  reject: (e: unknown) => void;
  config: StaylineAxiosRequestConfig & { _retryCount?: number };
};
let refreshWaitQueue: QueuedRetry[] = [];
let isRefreshInProgress = false;

function rejectRefreshWaitQueue(err: unknown): void {
  const q = refreshWaitQueue;
  refreshWaitQueue = [];
  const e =
    err instanceof Error
      ? err
      : err != null
        ? new Error(String(err))
        : new Error("auth_failed_after_refresh");
  for (const item of q) {
    item.reject(e);
  }
}

async function runRefreshRetriesAndOriginal(
  newAccessToken: string,
  originalRequest: StaylineAxiosRequestConfig & { _retryCount?: number }
): Promise<unknown> {
  const q = refreshWaitQueue;
  refreshWaitQueue = [];
  setAuthorizationHeader(originalRequest, newAccessToken);
  const leaderP = api(originalRequest);
  const others = q.map(({ resolve, reject, config }) => {
    setAuthorizationHeader(config, newAccessToken);
    return api(config).then(resolve, reject);
  });
  await Promise.allSettled([leaderP, ...others]);
  return await leaderP;
}

function attachUserFacingMessage(error: AxiosError): void {
  try {
    (error as AxiosError & { userMessage?: string }).userMessage = getErrorMessage(error);
  } catch {
    /* ignore */
  }
}

/**
 * Response interceptor:
 * - **401** (with credentials): single-flight refresh + queue; retry originals with new access token.
 * - **403 / 5xx**: record for monitoring; reject with `userMessage` (i18n) on the error object.
 */
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as StaylineAxiosRequestConfig & {
      _retryCount?: number;
    };
    if (!originalRequest) return Promise.reject(error);

    const url = String(originalRequest.url || "");
    if (url.includes("token/refresh") || url.includes("auth/refresh")) {
      attachUserFacingMessage(error);
      return Promise.reject(error);
    }

    const retries = originalRequest._retryCount ?? 0;
    if (
      error.response?.status === 401 &&
      !originalRequest.skipAuth &&
      retries < MAX_AUTH_RETRIES
    ) {
      originalRequest._retryCount = retries + 1;

      if (isRefreshInProgress) {
        return new Promise((resolve, reject) => {
          refreshWaitQueue.push({ resolve, reject, config: originalRequest });
        });
      }

      isRefreshInProgress = true;
      try {
        const newAccessToken = await refreshAccessTokenOnce();
        if (!newAccessToken) {
          rejectRefreshWaitQueue(error);
          try {
            recordApiFailureFromAxios(error);
            useIncidentStore.getState().ingestAxiosFailure(error);
          } catch (_) {
            /* ignore */
          }
          attachUserFacingMessage(error);
          return Promise.reject(error);
        }
        return await runRefreshRetriesAndOriginal(newAccessToken, originalRequest);
      } finally {
        isRefreshInProgress = false;
      }
    }

    const status = error.response?.status as number | undefined;
    if (status === 403 && !originalRequest.skipAuth) {
      try {
        recordApiFailureFromAxios(error);
        useIncidentStore.getState().ingestAxiosFailure(error);
      } catch (_) {
        /* ignore */
      }
      attachUserFacingMessage(error);
      return Promise.reject(error);
    }
    if (status != null && status >= 500) {
      try {
        recordApiFailureFromAxios(error);
        useIncidentStore.getState().ingestAxiosFailure(error);
      } catch (_) {
        /* ignore */
      }
      attachUserFacingMessage(error);
      return Promise.reject(error);
    }

    try {
      recordApiFailureFromAxios(error);
      useIncidentStore.getState().ingestAxiosFailure(error);
    } catch (_) {
      /* ignore */
    }
    attachUserFacingMessage(error);
    return Promise.reject(error);
  }
);
