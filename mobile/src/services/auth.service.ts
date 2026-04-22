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
        { timeout: 25000 }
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
  if (refreshToken) {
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
    const data = err.response?.data;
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
 * POST /auth/register/. Full-name form → firstname/lastname for `RegisterSerializer`.
 */
export async function register(payload: RegisterPayload): Promise<RegisterResult> {
  const email = payload.email.trim().toLowerCase();
  const nameParts = payload.full_name.trim().split(/\s+/).filter(Boolean);
  const firstname = nameParts[0] || "Guest";
  const lastname = nameParts.slice(1).join(" ") || firstname;
  return registerWithBody(
    {
      username: usernameFromEmail(email),
      email,
      password: payload.password,
      password_confirm: payload.password,
      firstname,
      lastname,
      mobile: (payload.phone || "").trim(),
    },
    email
  );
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
        api.post("/auth/reset-password/", {
          token: token.trim(),
          password,
        }),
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
