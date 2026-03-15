/**
 * Auth API: login, token storage in SecureStore, 401/403 handling, multi-language errors.
 */
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { api, TOKEN_KEY, REFRESH_TOKEN_KEY } from "./api";
import type { User } from "@/shared";

export interface LoginResponse {
  access: string;
  refresh: string;
  user: User;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

/** Store tokens in SecureStore (or localStorage on web) and return user + access token. */
async function storeTokens(access: string, refresh: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.setItem(TOKEN_KEY, access);
    localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  } else {
    await SecureStore.setItemAsync(TOKEN_KEY, access);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refresh);
  }
}

/**
 * POST /auth/login/. Stores JWT in SecureStore, returns user and access token.
 * Throws with message key for i18n: errors.invalid_credentials, errors.network_error, errors.server_error.
 */
export async function login(credentials: LoginCredentials): Promise<{ user: User; token: string }> {
  try {
    const { data } = await api.post<LoginResponse>("/auth/login/", {
      email: credentials.email.trim().toLowerCase(),
      password: credentials.password,
    });

    const { access, refresh, user } = data;
    if (!access || !user) {
      throw new Error("errors.server_error");
    }

    await storeTokens(access, refresh || access);
    return { user, token: access };
  } catch (err: any) {
    if (err.code === "ECONNABORTED" || err.message === "Network Error" || !err.response) {
      throw new Error("errors.network_error");
    }
    const status = err.response?.status;
    const data = err.response?.data;
    const detail = data?.detail || data?.message || (Array.isArray(data?.non_field_errors) ? data.non_field_errors[0] : undefined);
    if (status === 401 || status === 403) {
      throw new Error("errors.invalid_credentials");
    }
    if (status >= 500) {
      throw new Error("errors.server_error");
    }
    if (typeof detail === "string" && detail.length) {
      throw new Error(detail);
    }
    throw new Error("errors.server_error");
  }
}


/** Clear tokens from SecureStore / localStorage. */
export async function clearTokens(): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  }
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  phone?: string;
  password: string;
  terms_agree: boolean;
  marketing_emails?: boolean;
}

export type RegisterResult =
  | { requiresVerification: true; email?: string }
  | { requiresVerification: false; user: User; token: string };

/** Derive a unique username from email for backend (avoids collisions). */
function usernameFromEmail(email: string): string {
  const base = email.trim().toLowerCase().replace(/@.*$/, "").replace(/[^a-z0-9]/g, "_") || "user";
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base.slice(0, 120)}_${suffix}`.slice(0, 150);
}

const __DEV__ = typeof process !== "undefined" && process.env?.NODE_ENV !== "production";

/**
 * POST /auth/register/. On success: either auto-login (user + token) or requires email verification.
 * Backend returns 201 with { success: true, data: { user, email }, message } or 400 with { success: false, message, errors }.
 * Throws with i18n key: errors.email_exists, errors.weak_password, errors.network_error, errors.server_error.
 */
export async function register(payload: RegisterPayload): Promise<RegisterResult> {
  try {
    const email = payload.email.trim().toLowerCase();
    const body = {
      username: usernameFromEmail(email),
      email,
      password: payload.password,
      password_confirm: payload.password,
      name: payload.full_name.trim() || undefined,
      phone: payload.phone?.trim() || undefined,
    };
    if (__DEV__) {
      console.log("[Auth] Register request:", { url: "/auth/register/", bodyKeys: Object.keys(body) });
    }
    const response = await api.post<
      | { success: true; data: { user: User; email?: string }; message?: string }
      | { success?: boolean; user?: User; access?: string; refresh?: string; message?: string }
      | { success: false; message?: string; errors?: Record<string, string | string[]> }
    >("/auth/register/", body, { timeout: 25000 });

    const status = response?.status;
    const data = response?.data;

    if (__DEV__) {
      console.log("[Auth] Register response:", { status, success: (data as any)?.success, hasUser: !!(data as any)?.user || !!(data as any)?.data?.user });
    }

    if (status === 200 || status === 201) {
      const asSuccess = data as { success?: boolean; data?: { user: User; email?: string }; user?: User; access?: string; refresh?: string };
      const user = asSuccess.data?.user ?? asSuccess.user;
      const token = asSuccess.access;

      if (token && user) {
        await storeTokens(token, (asSuccess as any).refresh || token);
        return { requiresVerification: false, user, token };
      }
      if (user || asSuccess.data?.user) {
        const u = user ?? (asSuccess.data as any)?.user;
        const emailSent = (asSuccess.data as any)?.email ?? payload.email;
        return { requiresVerification: true, email: emailSent };
      }
      if (asSuccess.success === true && asSuccess.data) {
        return { requiresVerification: true, email: (asSuccess.data as any).email ?? payload.email };
      }
    }

    throw new Error("errors.server_error");
  } catch (err: any) {
    const status = err.response?.status;
    const data = err.response?.data;
    const hasResponse = status != null && err.response != null;

    if (__DEV__ && err.response) {
      console.log("[Auth] Register error response:", { status, data });
    }

    if (hasResponse && (status === 200 || status === 201)) {
      const d = data as { success?: boolean; data?: { user: User; email?: string }; user?: User };
      const user = d?.data?.user ?? d?.user;
      if (user) {
        return { requiresVerification: true, email: (d?.data as any)?.email ?? payload.email };
      }
    }

    if (!hasResponse && (err.code === "ECONNABORTED" || err.message === "Network Error" || !err.response)) {
      throw new Error("errors.network_error");
    }

    if (hasResponse && status === 400) {
      const msg =
        (typeof data?.message === "string" ? data.message : null) ??
        (Array.isArray(data?.errors?.email) ? data.errors.email[0] : data?.errors?.email) ??
        (Array.isArray(data?.email) ? data.email[0] : data?.email) ??
        (Array.isArray(data?.errors?.username) ? data.errors.username[0] : data?.errors?.username) ??
        (Array.isArray(data?.username) ? data.username[0] : data?.username) ??
        (Array.isArray(data?.errors?.password_confirm) ? data.errors.password_confirm[0] : data?.errors?.password_confirm) ??
        (Array.isArray(data?.password_confirm) ? data.password_confirm[0] : data?.password_confirm) ??
        (Array.isArray(data?.errors?.password) ? data.errors.password[0] : data?.errors?.password) ??
        (Array.isArray(data?.password) ? data.password[0] : data?.password) ??
        (Array.isArray(data?.non_field_errors) ? data.non_field_errors[0] : undefined) ??
        data?.detail;
      const s = typeof msg === "string" ? msg : "";
      if (s.toLowerCase().includes("email") || s.toLowerCase().includes("already exists")) {
        throw new Error("errors.email_exists");
      }
      if (s.toLowerCase().includes("password")) {
        throw new Error("errors.weak_password");
      }
      if (s.length) {
        throw new Error(s);
      }
      throw new Error("errors.validation_failed");
    }

    if (hasResponse && status >= 500) {
      throw new Error("errors.server_error");
    }

    if (!hasResponse) {
      throw new Error("errors.network_error");
    }

    throw new Error("errors.server_error");
  }
}

/**
 * POST /auth/forgot-password/. Sends reset link to email.
 * Throws with i18n key: errors.network_error, errors.server_error.
 */
export async function forgotPassword(email: string): Promise<void> {
  try {
    await api.post("/auth/forgot-password/", {
      email: email.trim().toLowerCase(),
    });
  } catch (err: any) {
    if (err.code === "ECONNABORTED" || err.message === "Network Error" || !err.response) {
      throw new Error("errors.network_error");
    }
    if (err.response?.status >= 500) {
      throw new Error("errors.server_error");
    }
    const detail = err.response?.data?.detail || err.response?.data?.message;
    if (typeof detail === "string" && detail.length) throw new Error(detail);
    throw new Error("errors.server_error");
  }
}

/**
 * POST /auth/reset-password/. Resets password with token from email link.
 * Throws with i18n key: auth.reset_link_expired, auth.invalid_token, errors.network_error, errors.server_error.
 */
export async function resetPassword(token: string, password: string): Promise<void> {
  try {
    await api.post("/auth/reset-password/", {
      token: token.trim(),
      password,
    });
  } catch (err: any) {
    if (err.code === "ECONNABORTED" || err.message === "Network Error" || !err.response) {
      throw new Error("errors.network_error");
    }
    const status = err.response?.status;
    const detail = err.response?.data?.detail || err.response?.data?.message;
    if (status === 400 || status === 401 || status === 404) {
      const msg = String(detail || "").toLowerCase();
      if (msg.includes("token") || msg.includes("expired") || msg.includes("invalid")) {
        throw new Error("auth.reset_link_expired");
      }
      throw new Error("auth.invalid_token");
    }
    if (status >= 500) {
      throw new Error("errors.server_error");
    }
    if (typeof detail === "string" && detail.length) throw new Error(detail);
    throw new Error("errors.server_error");
  }
}
