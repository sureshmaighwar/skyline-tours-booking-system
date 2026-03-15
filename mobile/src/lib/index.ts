/**
 * Inlined shared lib for mobile bundle (no resolution outside project root).
 */
export type { User, Room, Booking, StorageAdapter } from "./types";
export { setApiBaseUrl, setTokenGetter, getApiBaseUrl } from "./api";
export { getProfile } from "./auth.service";
export { createAuthStore } from "./authStore";
export type { AuthState } from "./authStore";
export { useBookingStore } from "./bookingStore";
