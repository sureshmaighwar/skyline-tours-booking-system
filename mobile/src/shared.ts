/**
 * Shared API and types for mobile. Re-exports from local lib (no ../../shared so Metro resolves inside project).
 * Import from "@/shared" everywhere.
 */
export type { AuthState, StorageAdapter, Room, Booking, User } from "./lib";
export { setApiBaseUrl, setTokenGetter, getApiBaseUrl } from "./lib";
export { getProfile } from "./lib";
export { createAuthStore } from "./lib";
export { useBookingStore } from "./lib";
