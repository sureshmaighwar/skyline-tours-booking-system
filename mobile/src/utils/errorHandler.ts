import axios, { type AxiosError } from "axios";

import i18n from "@/i18n";

type RetryOptions = {
  retries?: number;
  delayMs?: number;
  shouldRetry?: (error: any) => boolean;
};

const STATUS_KEY_MAP: Record<number, string> = {
  400: "errors.validation_error",
  401: "errors.unauthorized",
  403: "errors.forbidden",
  404: "errors.not_found",
  409: "errors.reservation_duplicate",
  429: "errors.too_many_attempts",
  500: "errors.server_error",
  502: "errors.server_error",
  503: "errors.server_error",
};

const SERVER_MESSAGE_KEY_MAP: Record<string, string> = {
  "Check-in date must be today or in the future.": "errors.check_in_past",
  "Check-in must be today or later.": "errors.check_in_past",
  "Must be after check_in.": "errors.check_out_before_check_in",
  "ID or passport number is required for guest booking.": "errors.id_passport_required",
  "ID or passport number must be at least 5 characters.": "errors.id_passport_min",
  "Guest email is required.": "errors.guest_email_required",
  "Guest phone is required.": "errors.guest_phone_required",
  "Enter a valid international phone number.": "errors.guest_phone_invalid",
  "You must agree to terms before booking.": "errors.terms_required",
  "You must agree to terms before reserving.": "errors.terms_required",
  "Duplicate booking found for same room and dates.": "errors.reservation_duplicate",
  "Duplicate reservation for same room and dates.": "errors.reservation_duplicate",
  "Room is not available for booking.": "errors.room_not_available",
  "Room is not available for reservation.": "errors.room_not_available",
  "Room is not available for the selected dates.": "errors.room_not_available",
  "Reservation is already canceled.": "errors.reservation_already_canceled",
  "Cannot pay for a canceled reservation.": "errors.reservation_canceled_payment",
  "transaction_id is required.": "errors.payment_transaction_required",
  "Payment verification failed or does not match this reservation.": "errors.payment_verification_failed",
  "Reservation already confirmed.": "errors.reservation_already_confirmed",
  "Guest reservation not found.": "errors.guest_reservation_not_found",
};

function t(key: string): string {
  return i18n.t(key) || key;
}

function isBenignClientNetworkError(error: any): boolean {
  const code = error?.code as string | undefined;
  const msg = String(error?.message ?? "");
  return (
    code === "ECONNABORTED" ||
    code === "ERR_NETWORK" ||
    code === "ETIMEDOUT" ||
    msg.includes("timeout of ") ||
    msg.includes("Network Error") ||
    msg.includes("Network request failed")
  );
}

/** Axios / fetch abort — not a user-facing "server" failure; avoid LogBox spam. */
function isAbortOrCancel(error: any): boolean {
  const code = error?.code as string | undefined;
  const name = error?.name as string | undefined;
  const msg = String(error?.message ?? "");
  return (
    code === "ERR_CANCELED" ||
    name === "CanceledError" ||
    name === "CancelledError" ||
    name === "AbortError" ||
    msg === "canceled" ||
    msg.includes("The user aborted") ||
    msg.includes("Request aborted")
  );
}

function hasLoggableApiErrorPayload(error: any): boolean {
  if (error == null) return false;
  if (typeof error === "string") return error.length > 0;
  if (axios.isAxiosError(error)) return true;
  if (error instanceof Error) return Boolean(error.message);
  if (error?.response) return true;
  if (error?.message || error?.code) return true;
  return false;
}

function maybeDevLog(error: any) {
  if (!__DEV__) return;
  if (isAbortOrCancel(error)) {
    console.debug("[api-error] (canceled/aborted)", {
      code: error?.code,
      message: error?.message,
    });
    return;
  }
  if (!hasLoggableApiErrorPayload(error)) {
    console.debug("[api-error] (empty/unrecognized)", error);
    return;
  }
  const payload = {
    status: error?.response?.status,
    data: error?.response?.data,
    message: error?.message,
    code: error?.code,
  };
  if (isBenignClientNetworkError(error)) {
    console.debug("[api-error] (client network/timeout)", payload);
    return;
  }
  console.error("[api-error]", payload);
}

function firstFieldString(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Array.isArray(value) && value.length) {
    for (const item of value) {
      const s = firstFieldString(item);
      if (s) return s;
    }
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const v of Object.values(value as Record<string, unknown>)) {
      const s = firstFieldString(v);
      if (s) return s;
    }
  }
  return undefined;
}

/** DRF / `{ success, message, errors }` shapes */
function extractValidationString(body: Record<string, unknown>): string | undefined {
  const errors = body.errors as Record<string, unknown> | undefined;
  if (errors && typeof errors === "object") {
    for (const v of Object.values(errors)) {
      const s = firstFieldString(v);
      if (s) return s;
    }
  }
  for (const key of ["detail", "message", "non_field_errors"]) {
    const s = firstFieldString(body[key]);
    if (s) return s;
  }
  for (const [k, v] of Object.entries(body)) {
    if (k === "success" || k === "data") continue;
    const s = firstFieldString(v);
    if (s) return s;
  }
  return undefined;
}

function normalizeErrorBody(data: unknown): Record<string, unknown> {
  if (data && typeof data === "object" && !Array.isArray(data)) {
    return data as Record<string, unknown>;
  }
  return {};
}

/** Build user-facing text from an HTTP error response (never treat real HTTP status as “offline”). */
function messageFromAxiosResponse(error: AxiosError): string {
  const response = error.response;
  if (!response) return t("errors.network_error");
  const status = response.status as number;
  const rawData = response.data;

  if (typeof rawData === "string") {
    const s = rawData.trim();
    if (status >= 400 && status < 500) {
      if (s.startsWith("<") || /^<!doctype/i.test(s)) return t("errors.validation_error");
      return s.length > 0 && s.length < 800 ? s : t("errors.validation_error");
    }
    if (status >= 500) {
      if (s.startsWith("<") || /^<!doctype/i.test(s)) return t(STATUS_KEY_MAP[status] || "errors.server_error");
      return s.length > 0 && s.length < 800 ? s : t(STATUS_KEY_MAP[status] || "errors.server_error");
    }
    return t(STATUS_KEY_MAP[status] || "errors.server_error");
  }

  const body = normalizeErrorBody(rawData);
  const message =
    (typeof body.message === "string" ? body.message : undefined) ??
    (typeof body.detail === "string" ? body.detail : undefined) ??
    undefined;

  if (message && SERVER_MESSAGE_KEY_MAP[message]) {
    return t(SERVER_MESSAGE_KEY_MAP[message]);
  }

  const validationMsg = extractValidationString(body);
  if (validationMsg && SERVER_MESSAGE_KEY_MAP[validationMsg]) {
    return t(SERVER_MESSAGE_KEY_MAP[validationMsg]);
  }
  if (validationMsg) return validationMsg;

  if (status >= 500 && typeof message === "string" && message.trim()) {
    return message.trim();
  }

  return t(STATUS_KEY_MAP[status] || "errors.server_error");
}

/**
 * Prefer the original Axios error (e.g. from `throw new Error(msg, { cause: axiosErr })`) so API 4xx
 * messages are never replaced by generic “network” copy.
 */
export function resolveErrorMessageForDisplay(error: unknown): string {
  if (axios.isAxiosError(error)) return getErrorMessage(error);
  if (error instanceof Error && error.cause !== undefined && axios.isAxiosError(error.cause)) {
    return getErrorMessage(error.cause);
  }
  return getErrorMessage(error);
}

export function getErrorMessage(error: any): string {
  if (error == null) return t("errors.network_error");
  if (isAbortOrCancel(error)) return t("errors.network_error");
  maybeDevLog(error);

  if (axios.isAxiosError(error) && error.response) {
    return messageFromAxiosResponse(error);
  }

  const userMessage = (error as { userMessage?: unknown }).userMessage;
  if (typeof userMessage === "string" && userMessage.trim()) {
    return userMessage.trim();
  }

  if (error instanceof Error && typeof error.message === "string" && error.message.trim()) {
    if (!axios.isAxiosError(error)) {
      return error.message.trim();
    }
  }

  if (error?.response != null) {
    return messageFromAxiosResponse(error as AxiosError);
  }

  return t("errors.network_error");
}

export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const retries = options.retries ?? 2;
  const delayMs = options.delayMs ?? 600;
  const shouldRetry =
    options.shouldRetry ??
    ((error: any) => !error?.response || error?.response?.status >= 500 || error?.response?.status === 429);

  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= retries || !shouldRetry(error)) throw error;
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  }
}
