import type { Reservation } from "@/lib/types";

/** Matches backend reservation reference (`booking_reference` on model, e.g. RES-########). */
export function reservationReferenceFromId(id: number): string {
  return `RES-${String(id).padStart(8, "0")}`;
}

export type ReservationPaymentUiStatus = "paid" | "pending" | "refunded";

export function reservationPaymentUiStatus(r: Reservation): ReservationPaymentUiStatus {
  if (r.canceled) return "refunded";
  const tp = Number(r.total_payment);
  const ap = Number(r.actually_paid);
  if (tp > 0 && ap >= tp) return "paid";
  return "pending";
}

/** Tab / badge status aligned with legacy `booking_status` strings. */
export type ReservationLifecycleStatus = "cancelled" | "completed" | "confirmed" | "pending";

export function reservationLifecycleStatus(r: Reservation): ReservationLifecycleStatus {
  if (r.canceled) return "cancelled";
  const today = new Date().toISOString().slice(0, 10);
  if (r.confirmed && r.check_out < today) return "completed";
  if (r.confirmed) return "confirmed";
  return "pending";
}

export function formatReservationTotalForDisplay(r: Reservation): string {
  return String(r.total_payment ?? "");
}
