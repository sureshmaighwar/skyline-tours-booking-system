/**
 * User-facing messages and DRF payload extraction from Axios errors.
 */
import axios from "axios";

export type ParsedAxiosError = {
  userMessage: string;
  status: number | null;
  drfDetail?: string;
  rawSnippet?: string;
};

function stringifyDrfBody(data: unknown): string {
  if (data == null) return "";
  if (typeof data === "string") return data;
  if (typeof data !== "object") return String(data);
  const o = data as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof o.detail === "string") parts.push(o.detail);
  else if (Array.isArray(o.detail)) parts.push(o.detail.map(String).join(" "));
  if (Array.isArray(o.non_field_errors)) parts.push(o.non_field_errors.map(String).join(" "));
  if (o.errors && typeof o.errors === "object") {
    try {
      parts.push(JSON.stringify(o.errors));
    } catch {
      parts.push(String(o.errors));
    }
  }
  if (typeof o.message === "string") parts.push(o.message);
  return parts.filter(Boolean).join(" — ") || "";
}

/**
 * Extract a short JSON snippet for debugging (max length).
 */
export function formatResponseBodyForDisplay(data: unknown, maxLen = 4000): string {
  try {
    const s = typeof data === "string" ? data : JSON.stringify(data, null, 2);
    return s.length > maxLen ? `${s.slice(0, maxLen)}…` : s;
  } catch {
    return String(data);
  }
}

export function parseAxiosError(error: unknown): ParsedAxiosError {
  if (!axios.isAxiosError(error)) {
    return {
      userMessage: error instanceof Error ? error.message : String(error),
      status: null,
    };
  }

  const status = error.response?.status ?? null;
  const data = error.response?.data;

  if (!error.response) {
    const code = error.code;
    if (code === "ECONNABORTED" || error.message?.toLowerCase().includes("timeout")) {
      return {
        userMessage: "Request timeout - server took too long to respond",
        status: null,
      };
    }
    return {
      userMessage: "Network error - check your connection",
      status: null,
    };
  }

  const drf = stringifyDrfBody(data);

  if (status === 401) {
    return {
      userMessage: drf || "Authentication required - please log in",
      status,
      drfDetail: drf || undefined,
    };
  }
  if (status === 403) {
    return {
      userMessage: drf || "Permission denied - insufficient privileges",
      status,
      drfDetail: drf || undefined,
    };
  }
  if (status === 404) {
    return {
      userMessage: drf || "Resource not found - endpoint may not exist",
      status,
      drfDetail: drf || undefined,
    };
  }
  if (status != null && status >= 500) {
    return {
      userMessage: drf || "Server error - contact administrator",
      status,
      drfDetail: drf || undefined,
      rawSnippet: formatResponseBodyForDisplay(data, 2000),
    };
  }

  return {
    userMessage: drf || error.message || "Request failed.",
    status,
    drfDetail: drf || undefined,
    rawSnippet: data ? formatResponseBodyForDisplay(data, 2000) : undefined,
  };
}
