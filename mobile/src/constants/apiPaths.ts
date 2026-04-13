/**
 * API path segments relative to `EXPO_PUBLIC_API_URL` (axios baseURL).
 * Env values may be passed with or without leading/trailing slashes; we normalize.
 */
function normalizeSegment(raw: string | undefined, fallback: string): string {
  const s = (raw ?? fallback).trim().replace(/^\/+/, "").replace(/\/+$/, "");
  return s.length ? s : fallback.replace(/^\/+|\/+$/g, "");
}

export const RESERVATIONS_SEGMENT = normalizeSegment(
  process.env.EXPO_PUBLIC_RESERVATIONS_URL,
  "reservations"
);

export const ROOMS_SEGMENT = normalizeSegment(process.env.EXPO_PUBLIC_ROOMS_URL, "rooms");

export const TRANSACTIONS_SEGMENT = normalizeSegment(
  process.env.EXPO_PUBLIC_TRANSACTIONS_URL,
  "transactions"
);

export function reservationsPath(suffix = ""): string {
  const s = suffix.startsWith("/") ? suffix.slice(1) : suffix;
  return s ? `${RESERVATIONS_SEGMENT}/${s}` : `${RESERVATIONS_SEGMENT}/`;
}

export function roomsPath(suffix = ""): string {
  const s = suffix.startsWith("/") ? suffix.slice(1) : suffix;
  return s ? `${ROOMS_SEGMENT}/${s}` : `${ROOMS_SEGMENT}/`;
}

export function transactionsPath(suffix = ""): string {
  const s = suffix.startsWith("/") ? suffix.slice(1) : suffix;
  return s ? `${TRANSACTIONS_SEGMENT}/${s}` : `${TRANSACTIONS_SEGMENT}/`;
}
