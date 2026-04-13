/**
 * Inlined shared lib for mobile bundle (no resolution outside project root).
 */
export type {
  User,
  UserTypeRef,
  Room,
  Reservation,
  ReservationWithRoom,
  TransactionLog,
  StorageAdapter,
} from "./types";
export { setApiBaseUrl, setTokenGetter, getApiBaseUrl } from "./api";
export { getProfile } from "@/services/profile.service";
export { createAuthStore } from "./authStore";
export type { AuthState } from "./authStore";
export { useReservationStore } from "./reservationStore";
