/**
 * JWT storage keys — shared by axios client and Zustand persist rehydration (no imports from services/api).
 */
export const TOKEN_KEY = "stayline_access_token";
export const REFRESH_TOKEN_KEY = "stayline_refresh_token";

/** Zustand persist name in lib/authStore (must match create() persist `name`). */
export const AUTH_PERSIST_STORAGE_KEY = "skyline-auth";

/** Alias for older bundles / HMR; same value as AUTH_PERSIST_STORAGE_KEY. */
export const AUTH_STORAGE_KEY = AUTH_PERSIST_STORAGE_KEY;
