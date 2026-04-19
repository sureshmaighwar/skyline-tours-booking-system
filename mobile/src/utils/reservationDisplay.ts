import type { Reservation, ReservationWithRoom } from "@/lib/types";

/** List/detail payloads may nest `room` as an object (`ReservationWithRoom`). Status helpers only read payment / date flags. */
export type ReservationForStatus = Reservation | ReservationWithRoom;

/** Matches backend reservation reference (`booking_reference` on model, e.g. RES-########). */
export function reservationReferenceFromId(id: number): string {
  return `RES-${String(id).padStart(8, "0")}`;
}

export type ReservationPaymentUiStatus = "paid" | "pending" | "refunded";

export function reservationPaymentUiStatus(r: ReservationForStatus): ReservationPaymentUiStatus {
  if (r.canceled) return "refunded";
  const tp = Number(r.total_payment);
  const ap = Number(r.actually_paid);
  if (tp > 0 && ap >= tp) return "paid";
  return "pending";
}

/** Tab / badge status aligned with legacy `booking_status` strings. */
export type ReservationLifecycleStatus = "cancelled" | "completed" | "confirmed" | "pending";

export function reservationLifecycleStatus(r: ReservationForStatus): ReservationLifecycleStatus {
  if (r.canceled) return "cancelled";
  const today = new Date().toISOString().slice(0, 10);
  if (r.confirmed && r.check_out < today) return "completed";
  if (r.confirmed) return "confirmed";
  return "pending";
}

export function formatReservationTotalForDisplay(r: ReservationForStatus): string {
  return String(r.total_payment ?? "");
}
