/**
 * Shared API and types for mobile. Re-exports from local lib (no ../../shared so Metro resolves inside project).
 * Import from "@/shared" everywhere.
 */
export type {
  AuthState,
  StorageAdapter,
  Room,
  Reservation,
  ReservationWithRoom,
  TransactionLog,
  User,
  UserTypeRef,
} from "./lib";
export { setApiBaseUrl, setTokenGetter, getApiBaseUrl } from "./lib";
export { getProfile } from "./lib";
export { createAuthStore } from "./lib";
export { useReservationStore } from "./lib";
