/**
 * Admin reservations list UI — filter state and badges (Stayline admin).
 * API fields mirror `AdminReservationsParams` / `AdminReservation`.
 */
import type { AdminReservationsParams } from "@/services/admin.service";

export type ReservationStatusFilter =
  | "all"
  | "confirmed"
  | "canceled"
  | "hold"
  | "pending"
  | "completed";

export type SourceFilterValue =
  | "all"
  | "ota"
  | "booking.com"
  | "airbnb"
  | "expedia"
  | "direct"
  | "walk_in"
  | "phone";

/** Backend `payment_status` filter (see `PaymentStatus` + `AdminBookingFilter`). */
export type PaymentStatusFilter = "" | "paid" | "pending" | "refunded";

export interface ReservationListFilterState {
  search: string;
  status: ReservationStatusFilter;
  source: SourceFilterValue;
  checkInFrom: string;
  checkInTo: string;
  checkOutFrom: string;
  checkOutTo: string;
  roomId: string;
  paymentStatus: PaymentStatusFilter;
}

export const defaultReservationListFilters = (): ReservationListFilterState => ({
  search: "",
  status: "all",
  source: "all",
  checkInFrom: "",
  checkInTo: "",
  checkOutFrom: "",
  checkOutTo: "",
  roomId: "",
  paymentStatus: "",
});

export function filtersToListParams(
  f: ReservationListFilterState,
  page: number,
  pageSize: number
): AdminReservationsParams {
  const params: AdminReservationsParams = {
    page,
    page_size: pageSize,
    search: f.search.trim() || undefined,
    check_in_from: f.checkInFrom.trim() || undefined,
    check_in_to: f.checkInTo.trim() || undefined,
    check_out_from: f.checkOutFrom.trim() || undefined,
    check_out_to: f.checkOutTo.trim() || undefined,
    room_id: f.roomId.trim() || undefined,
    payment_status: f.paymentStatus || undefined,
  };

  if (f.status !== "all") {
    params.reservation_status = f.status === "canceled" ? "canceled" : f.status;
  }

  switch (f.source) {
    case "ota":
      params.has_ota = true;
      break;
    case "direct":
    case "walk_in":
    case "phone":
      params.ota_source = "direct";
      break;
    case "all":
      break;
    default:
      params.ota_source = f.source;
  }

  return params;
}

export function filtersToExportQuery(f: ReservationListFilterState): Record<string, string> {
  const qp: Record<string, string> = {};
  const s = f.search.trim();
  if (s) qp.search = s;
  if (f.status && f.status !== "all") qp.reservation_status = f.status === "canceled" ? "canceled" : f.status;
  if (f.paymentStatus) qp.payment_status = f.paymentStatus;
  if (f.checkInFrom.trim()) qp.check_in_from = f.checkInFrom.trim();
  if (f.checkInTo.trim()) qp.check_in_to = f.checkInTo.trim();
  if (f.checkOutFrom.trim()) qp.check_out_from = f.checkOutFrom.trim();
  if (f.checkOutTo.trim()) qp.check_out_to = f.checkOutTo.trim();
  if (f.roomId.trim()) qp.room_id = f.roomId.trim();
  switch (f.source) {
    case "ota":
      qp.has_ota = "true";
      break;
    case "direct":
    case "walk_in":
    case "phone":
      qp.ota_source = "direct";
      break;
    case "all":
      break;
    default:
      qp.ota_source = f.source;
  }
  return qp;
}
