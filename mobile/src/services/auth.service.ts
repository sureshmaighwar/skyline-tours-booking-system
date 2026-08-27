/**
 * Auth API: login, token storage in SecureStore, 401/403 handling, multi-language errors.
 */
import { Platform } from "react-native";

import * as SecureStore from "expo-secure-store";

import type { User } from "@/shared";
import { getErrorMessage, withRetry } from "@/utils/errorHandler";

import { TOKEN_KEY, REFRESH_TOKEN_KEY } from "@/constants/authStorageKeys";

import {
  api,
  scheduleProactiveAccessRefresh,
  clearProactiveRefreshSchedule,
  refreshSessionAccessToken,
  type StaylineAxiosRequestConfig,
} from "./api";

export interface LoginResponse {
  access: string;
  refresh: string;
  user: User;
}

/** Successful login with JWT. */
export type LoginSuccess = { user: User; token: string };

/** Booking.com import user must set password via email link (no JWT issued). */
export type LoginRequiresPasswordReset = {
  requiresPasswordReset: true;
  email: string;
  message?: string;
};

export type LoginResult = LoginSuccess | LoginRequiresPasswordReset;

export interface LoginCredentials {
  email: string;
  password: string;
}

/**
 * Persist JWT after Google/Facebook OAuth (`POST /auth/google/` or `/auth/facebook/`).
 * Call after parsing `access` / `refresh` from the API envelope.
 */
export async function persistOAuthTokens(access: string, refresh: string): Promise<void> {
  await storeTokens(access, refresh || access);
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
  api.defaults.headers.common.Authorization = `Bearer ${access}`;
  scheduleProactiveAccessRefresh(access);
}

/**
 * POST /auth/login/. Stores JWT in SecureStore when login succeeds.
 * For OTA-imported users who must set a password, returns `requiresPasswordReset` (no tokens).
 * Throws with message key for i18n: errors.invalid_credentials, errors.network_error, errors.server_error.
 */
export async function login(credentials: LoginCredentials): Promise<LoginResult> {
  try {
    // Backend login can take 15+ s with default password hasher; use longer timeout so response is received
    const { data } = await withRetry(() =>
      api.post<
        LoginResponse & {
          requires_password_reset?: boolean;
          success?: boolean;
          message?: string;
          email?: string;
        }
      >(
        "/auth/login/",
        {
          email: credentials.email.trim().toLowerCase(),
          password: credentials.password,
        },
        { skipAuth: true, timeout: 25000 } as StaylineAxiosRequestConfig
      ),
      { retries: 1 }
    );

    if (data.requires_password_reset) {
      return {
        requiresPasswordReset: true,
        email: (data.email ?? credentials.email).trim().toLowerCase(),
        message: typeof data.message === "string" ? data.message : undefined,
      };
    }

    const { access, refresh, user } = data;
    if (!access || !user) {
      throw new Error("errors.server_error");
    }

    await storeTokens(access, refresh || access);
    return { user, token: access };
  } catch (err: any) {
    const status = err.response?.status;
    if (status === 401 || status === 403) {
      throw new Error("errors.invalid_credentials");
    }
    throw new Error(getErrorMessage(err));
  }
}


/** Clear tokens from SecureStore / localStorage. */
export async function clearTokens(): Promise<void> {
  clearProactiveRefreshSchedule();
  delete api.defaults.headers.common.Authorization;
  if (Platform.OS === "web") {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  }
}

/**
 * POST /auth/verify-email/ with token from the email link (AllowAny — no JWT required).
 * Returns the verified user profile payload.
 */
export async function verifyEmailWithToken(token: string): Promise<User> {
  const trimmed = token.trim();
  if (!trimmed) {
    throw new Error("errors.validation_error");
  }
  try {
    const { data } = await api.post<{
      message?: string;
      success?: boolean;
      data?: { user?: User };
    }>("/auth/verify-email/", { token: trimmed }, {
      skipAuth: true,
      timeout: 30_000,
    } as StaylineAxiosRequestConfig);
    const user = data?.data?.user;
    if (!user || typeof user !== "object") {
      throw new Error("errors.server_error");
    }
    return user as User;
  } catch (err: unknown) {
    const status = (err as { response?: { status?: number } })?.response?.status;
    if (status === 400) {
      throw new Error("auth.verify_email_invalid_token");
    }
    throw new Error(getErrorMessage(err));
  }
}

/**
 * POST /auth/resend-verification/ — queue a new verification email (AllowAny, no JWT).
 * Backend returns 200 with a generic message even if the email is unknown (privacy).
 */
export async function resendVerificationEmail(email: string): Promise<void> {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed) {
    throw new Error("errors.validation_error");
  }
  try {
    await api.post<{ success?: boolean; message?: string }>(
      "/auth/resend-verification/",
      { email: trimmed },
      { skipAuth: true, timeout: 30_000 } as StaylineAxiosRequestConfig
    );
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err));
  }
}

/**
 * Rotate access JWT using stored refresh (shared queue with axios 401 interceptor).
 */
export async function refreshTokens(): Promise<string | null> {
  return refreshSessionAccessToken();
}

/**
 * POST /auth/logout/ with refresh body (blacklist), then clear local tokens.
 */
export async function logoutSession(): Promise<void> {
  const isValidJwtLikeRefresh = (token: string): boolean => {
    const t = token.trim();
    if (!t || t.split(".").length !== 3) return false;
    try {
      const payloadRaw = t.split(".")[1] ?? "";
      const base64 = payloadRaw.replace(/-/g, "+").replace(/_/g, "/");
      if (typeof atob !== "function") return true;
      const json = atob(base64);
      const payload = JSON.parse(json) as { exp?: number };
      if (typeof payload.exp !== "number") return true;
      return payload.exp * 1000 > Date.now() + 5_000;
    } catch {
      return false;
    }
  };

  let refreshToken: string | null = null;
  if (Platform.OS === "web") {
    refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
  } else {
    try {
      refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    } catch {
      refreshToken = null;
    }
  }
  if (refreshToken && isValidJwtLikeRefresh(refreshToken)) {
    try {
      await api.post("/auth/logout/", { refresh: refreshToken });
    } catch {
      /* still clear local session */
    }
  }
  try {
    const { oauthProviderLogout } = await import("./oauth.service");
    await oauthProviderLogout();
  } catch {
    /* ignore */
  }
  await clearTokens();
}

export interface ProfileUpdatePayload {
  name?: string;
  firstname?: string;
  middlename?: string | null;
  lastname?: string;
  mobile?: string;
  nationality?: string | null;
  preferred_language?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  date_of_birth?: string | null;
}

function unwrapProfileEnvelope<T>(body: unknown): T {
  const b = body as { success?: boolean; data?: T } | T;
  if (b && typeof b === "object" && "success" in b && "data" in b && (b as { data?: T }).data !== undefined) {
    return (b as { data: T }).data;
  }
  return b as T;
}

function profileWriteBody(payload: ProfileUpdatePayload): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const first =
    payload.firstname ?? payload.first_name ?? (payload.name ? String(payload.name).trim().split(/\s+/)[0] : undefined);
  const last =
    payload.lastname ??
    payload.last_name ??
    (payload.name ? String(payload.name).trim().split(/\s+/).slice(1).join(" ") : undefined);
  if (first !== undefined) out.firstname = first;
  if (last !== undefined) out.lastname = last;
  if (payload.middlename !== undefined) out.middlename = payload.middlename;
  if (payload.nationality !== undefined) out.nationality = payload.nationality;
  if (payload.preferred_language !== undefined) out.preferred_language = payload.preferred_language;
  const mobile = payload.mobile ?? payload.phone;
  if (mobile !== undefined) out.mobile = mobile;
  return out;
}

/**
 * PUT /auth/profile/ — same handler as `/auth/me/`; body uses DB-aligned API names.
 */
export async function updateAuthenticatedProfile(
  payload: ProfileUpdatePayload
): Promise<User> {
  try {
    const { data } = await withRetry(
      () => api.put<unknown>("/auth/profile/", profileWriteBody(payload)),
      { retries: 1 }
    );
    return unwrapProfileEnvelope<User>(data);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err));
  }
}

/** GET /auth/profile/ — returns `data` when the backend wraps `{ success, data }`. */
export async function getAuthProfile(): Promise<User> {
  try {
    const { data } = await withRetry(() => api.get<unknown>("/auth/profile/"), { retries: 1 });
    return unwrapProfileEnvelope<User>(data);
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err));
  }
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  phone?: string;
  /** ISO 3166-1 alpha-2 from phone picker (e.g. EG) — sent as `nationality` hint for E.164 parsing. */
  phone_country_code?: string;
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

/** First string from DRF / nested validation error values. */
function drfFirstErrorString(value: unknown): string | undefined {
  if (value == null) return undefined;
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    for (const item of value) {
      const s = drfFirstErrorString(item);
      if (s) return s;
    }
    return undefined;
  }
  if (typeof value === "object") {
    const o = value as Record<string, unknown>;
    if (typeof o.string === "string" && o.string.trim()) return o.string.trim();
    if (typeof o.message === "string" && o.message.trim()) return o.message.trim();
    for (const v of Object.values(o)) {
      const s = drfFirstErrorString(v);
      if (s) return s;
    }
  }
  return undefined;
}

/** Collect human-readable strings from nested DRF error structures (dicts of lists, ErrorDetail JSON, etc.). */
function collectDrfErrorStrings(value: unknown, depth = 0): string[] {
  if (depth > 10 || value == null) return [];
  if (typeof value === "string" && value.trim()) return [value.trim()];
  if (Array.isArray(value)) {
    return value.flatMap((item) => collectDrfErrorStrings(item, depth + 1));
  }
  if (typeof value === "object") {
    const o = value as Record<string, unknown>;
    if (typeof o.string === "string" && o.string.trim()) return [o.string.trim()];
    if (typeof o.message === "string" && o.message.trim()) return [o.message.trim()];
    return Object.values(o).flatMap((v) => collectDrfErrorStrings(v, depth + 1));
  }
  return [];
}

const REGISTER_FIELD_ERROR_KEYS = new Set([
  "mobile",
  "phone",
  "email",
  "username",
  "password",
  "password_confirm",
  "firstname",
  "first_name",
  "lastname",
  "last_name",
  "nationality",
  "preferred_language",
  "non_field_errors",
]);

/** Coerce axios `response.data` when gateways return JSON as text or HTML-wrapped bodies fail parse. */
function normalizeRegisterErrorPayload(data: unknown): Record<string, unknown> | undefined {
  if (data == null) return undefined;
  if (typeof data === "object" && !Array.isArray(data)) return data as Record<string, unknown>;
  if (typeof data === "string") {
    const t = data.trim();
    if (t.startsWith("{") || t.startsWith("[")) {
      try {
        const parsed = JSON.parse(t) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
      } catch {
        /* ignore */
      }
    }
    return { detail: data };
  }
  return undefined;
}

/** `errors` map from register 400 body (top-level or wrapped under `data`). */
function extractRegisterApiErrors(data: unknown): Record<string, unknown> {
  const d = normalizeRegisterErrorPayload(data);
  if (!d) return {};
  const top = d.errors;
  if (top && typeof top === "object" && !Array.isArray(top)) {
    const o = top as Record<string, unknown>;
    if (Object.keys(o).length > 0) return o;
  }
  const inner = d.data as Record<string, unknown> | undefined;
  if (inner) {
    const nested = inner.errors;
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      const no = nested as Record<string, unknown>;
      if (Object.keys(no).length > 0) return no;
    }
    const fe = inner.field_errors ?? inner.validation_errors;
    if (fe && typeof fe === "object" && !Array.isArray(fe)) return fe as Record<string, unknown>;
  }
  const root: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) {
    if (k === "success" || k === "message" || k === "data" || k === "detail" || k === "errors") continue;
    if (REGISTER_FIELD_ERROR_KEYS.has(k)) root[k] = v;
  }
  if (Object.keys(root).length > 0) return root;
  return {};
}

/** First actionable message from any nested ``errors`` object (handles non-empty but oddly shaped maps). */
function firstMessageFromErrorsMap(errs: Record<string, unknown>): string | undefined {
  const direct = firstRegisterFieldMessage(errs);
  if (direct) return direct;
  const flat = collectDrfErrorStrings(errs);
  return flat[0];
}

function firstDetailString(d: Record<string, unknown> | undefined): string | undefined {
  if (!d) return undefined;
  const det = d.detail;
  if (typeof det === "string" && det.trim()) return det.trim();
  if (Array.isArray(det) && det.length && typeof det[0] === "string") return det[0].trim();
  const err = d.error;
  if (typeof err === "string" && err.trim()) return err.trim();
  return undefined;
}

function firstRegisterFieldMessage(errs: Record<string, unknown>): string | undefined {
  const order = [
    "mobile",
    "phone",
    "email",
    "username",
    "password_confirm",
    "password",
    "firstname",
    "first_name",
    "lastname",
    "last_name",
    "nationality",
    "preferred_language",
    "non_field_errors",
  ];
  for (const key of order) {
    const s = drfFirstErrorString(errs[key]);
    if (s) return s;
  }
  for (const v of Object.values(errs)) {
    const s = drfFirstErrorString(v);
    if (s) return s;
  }
  return undefined;
}

export interface RegisterAccountPayload {
  firstname: string;
  lastname: string;
  email: string;
  mobile: string;
  password: string;
  password_confirm: string;
}

async function registerWithBody(
  body: Record<string, unknown>,
  emailForFallback: string
): Promise<RegisterResult> {
  try {
    if (__DEV__) {
      console.log("[Auth] Register request:", { url: "/auth/register/", bodyKeys: Object.keys(body) });
    }
    const response = await api.post<
      | { success: true; data: { user: User; email?: string }; message?: string }
      | { success?: boolean; user?: User; access?: string; refresh?: string; message?: string }
      | { success: false; message?: string; errors?: Record<string, string | string[]> }
    >("/auth/register/", body, {
      skipAuth: true,
      timeout: 60_000,
    } as StaylineAxiosRequestConfig);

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
        const emailSent = (asSuccess.data as any)?.email ?? emailForFallback;
        return { requiresVerification: true, email: emailSent };
      }
      if (asSuccess.success === true && asSuccess.data) {
        return { requiresVerification: true, email: (asSuccess.data as any).email ?? emailForFallback };
      }
    }

    throw new Error("errors.server_error");
  } catch (err: any) {
    const status = err.response?.status;
    const rawData = err.response?.data;
    const data = normalizeRegisterErrorPayload(rawData) ?? rawData;
    const hasResponse = status != null && err.response != null;

    if (__DEV__ && err.response) {
      console.log("[Auth] Register error response:", { status, data });
    }

    if (hasResponse && (status === 200 || status === 201)) {
      const d = data as { success?: boolean; data?: { user: User; email?: string }; user?: User };
      const user = d?.data?.user ?? d?.user;
      if (user) {
        return { requiresVerification: true, email: (d?.data as any)?.email ?? emailForFallback };
      }
    }

    if (!hasResponse && (err.code === "ECONNABORTED" || err.message === "Network Error" || !err.response)) {
      throw new Error("errors.network_error");
    }

    if (hasResponse && status === 400) {
      const d400 = normalizeRegisterErrorPayload(data) ?? (data as Record<string, unknown> | undefined);
      const errObj = extractRegisterApiErrors(data);
      let fieldMsg = firstRegisterFieldMessage(errObj);
      if (!fieldMsg && d400?.errors && typeof d400.errors === "object" && !Array.isArray(d400.errors)) {
        fieldMsg = firstMessageFromErrorsMap(d400.errors as Record<string, unknown>);
      }
      if (!fieldMsg) {
        fieldMsg = firstDetailString(d400);
      }
      const genericMsg =
        typeof d400?.message === "string" ? String(d400.message).trim() : "";
      // Prefer field errors / detail over API default "Validation failed." so users see the real reason.
      const s = fieldMsg || (genericMsg && genericMsg !== "Validation failed." ? genericMsg : "") || "";

      const mobileMsg = drfFirstErrorString(errObj.mobile) ?? drfFirstErrorString(errObj.phone);
      if (
        mobileMsg &&
        (/phone number already exists|use a different number/i.test(mobileMsg) ||
          (/already exists/i.test(mobileMsg) && /phone|mobile/i.test(mobileMsg)))
      ) {
        throw new Error("errors.phone_exists");
      }
      if (/phone number already exists|use a different number/i.test(s)) {
        throw new Error("errors.phone_exists");
      }
      if (
        /invalid phone|phone number is not valid|e\.164|phone number length is invalid|invalid mobile/i.test(s)
      ) {
        throw new Error("errors.phone_invalid");
      }
      if (/username already exists/i.test(s)) {
        throw new Error("errors.validation_failed");
      }
      if (/email already exists|an account with this email/i.test(s)) {
        throw new Error("errors.email_exists");
      }
      if (s.toLowerCase().includes("password")) {
        throw new Error("errors.weak_password");
      }
      if (s.length) {
        throw new Error(s);
      }
      if (genericMsg) {
        throw new Error(genericMsg);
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
 * POST /auth/register/. Full-name form → firstname/lastname for `RegisterSerializer`.
 */
export async function register(payload: RegisterPayload): Promise<RegisterResult> {
  const email = payload.email.trim().toLowerCase();
  const nameParts = payload.full_name.trim().split(/\s+/).filter(Boolean);
  const firstname = nameParts[0] || "Guest";
  const lastname = nameParts.slice(1).join(" ") || firstname;
  const body: Record<string, unknown> = {
    username: usernameFromEmail(email),
    email,
    password: payload.password,
    password_confirm: payload.password,
    firstname,
    lastname,
    mobile: (payload.phone || "").trim(),
    product_announcement_opt_in: Boolean(payload.marketing_emails),
  };
  const cc = (payload.phone_country_code || "").trim().toUpperCase();
  if (cc.length === 2 && /^[A-Z]{2}$/.test(cc)) {
    body.nationality = cc;
  }
  return registerWithBody(body, email);
}

export async function registerAccount(data: RegisterAccountPayload): Promise<RegisterResult> {
  const email = data.email.trim().toLowerCase();
  return registerWithBody(
    {
      username: usernameFromEmail(email),
      email,
      password: data.password,
      password_confirm: data.password_confirm,
      firstname: data.firstname.trim(),
      lastname: data.lastname.trim(),
      mobile: (data.mobile || "").trim(),
    },
    email
  );
}

/**
 * POST /auth/forgot-password/. Sends reset link to email.
 * Throws with i18n key: errors.network_error, errors.server_error.
 */
export async function forgotPassword(email: string): Promise<void> {
  try {
    await withRetry(
      () =>
        api.post("/auth/forgot-password/", {
          email: email.trim().toLowerCase(),
        }),
      { retries: 1 }
    );
  } catch (err: any) {
    throw new Error(getErrorMessage(err));
  }
}

/**
 * POST /auth/reset-password/. Resets password with token from email link.
 * Throws with i18n key: auth.reset_link_expired, auth.invalid_token, errors.network_error, errors.server_error.
 */
/**
 * PUT /auth/change-password/. Authenticated user; invalidates password (re-login recommended).
 */
export async function changePassword(
  currentPassword: string,
  newPassword: string,
  newPasswordConfirm: string
): Promise<void> {
  try {
    await withRetry(
      () =>
        api.put(
          "/auth/change-password/",
          {
            current_password: currentPassword,
            new_password: newPassword,
            new_password_confirm: newPasswordConfirm,
          },
          { timeout: 20000 }
        ),
      { retries: 0 }
    );
  } catch (err: unknown) {
    throw new Error(getErrorMessage(err));
  }
}

export async function resetPassword(token: string, password: string): Promise<void> {
  try {
    await withRetry(
      () =>
        api.post(
          "/auth/reset-password/",
          {
            token: token.trim(),
            password,
          },
          { skipAuth: true } as StaylineAxiosRequestConfig
        ),
      { retries: 1 }
    );
  } catch (err: any) {
    const status = err.response?.status;
    const detail = err.response?.data?.detail || err.response?.data?.message;
    if (status === 400 || status === 401 || status === 404) {
      const msg = String(detail || "").toLowerCase();
      if (msg.includes("token") || msg.includes("expired") || msg.includes("invalid")) {
        throw new Error("auth.reset_link_expired");
      }
      throw new Error("auth.invalid_token");
    }
    throw new Error(getErrorMessage(err));
  }
}

export const authService = {
  login: (email: string, password: string) => login({ email, password }),
  logout: logoutSession,
  register: registerAccount,
  registerFromFullName: register,
  getProfile: getAuthProfile,
  updateProfile: updateAuthenticatedProfile,
  refreshTokens,
  forgotPassword,
  changePassword,
  resetPassword,
  clearTokens,
};
