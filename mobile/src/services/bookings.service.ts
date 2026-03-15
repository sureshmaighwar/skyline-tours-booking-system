/**
 * Bookings API: list, detail, cancel. Uses mobile api (authenticated).
 * Backend returns { success, data }; we unwrap to data.
 */
import { api } from "./api";
import type { Booking } from "@/shared";

export interface GetBookingsParams {
  page?: number;
  page_size?: number;
  booking_status?: "all" | "upcoming" | "completed" | "cancelled";
  search?: string;
  date_from?: string;
  date_to?: string;
}

export interface PaginatedBookings {
  results: Booking[];
  count: number;
  next: string | null;
  previous: string | null;
}

function unwrap<T>(response: { data?: { success?: boolean; data?: T }; data?: T }): T | undefined {
  const body = response.data as any;
  if (!body) return undefined;
  if (body.success !== undefined && body.data !== undefined) return body.data as T;
  return body as T;
}

export async function getBookings(params: GetBookingsParams = {}): Promise<PaginatedBookings> {
  const query: Record<string, string | number | undefined> = {};
  if (params.page != null) query.page = params.page;
  if (params.page_size != null) query.page_size = params.page_size;
  if (params.search) query.search = params.search;
  if (params.date_from) query.date_from = params.date_from;
  if (params.date_to) query.date_to = params.date_to;
  if (params.booking_status && params.booking_status !== "all") {
    query.booking_status = params.booking_status;
  }
  const response = await api.get("/bookings/", { params: query });
  const payload = unwrap<PaginatedBookings>(response) ?? (response.data as any);
  if (payload && "results" in payload) {
    return {
      results: payload.results ?? [],
      count: payload.count ?? payload.results?.length ?? 0,
      next: payload.next ?? null,
      previous: payload.previous ?? null,
    };
  }
  const results = Array.isArray(payload) ? payload : [];
  return { results, count: results.length, next: null, previous: null };
}

export async function getBookingById(id: string | number): Promise<Booking> {
  const response = await api.get(`/bookings/${id}/`);
  const payload = unwrap<Booking>(response);
  if (payload) return payload;
  return response.data as Booking;
}

export async function cancelBooking(id: string | number): Promise<Booking> {
  const response = await api.post(`/bookings/${id}/cancel/`);
  const payload = unwrap<{ booking?: Booking }>(response);
  if (payload?.booking) return payload.booking;
  const data = (response.data as any)?.data;
  return data?.booking ?? data ?? response.data;
}

export interface BookingInvoiceData {
  booking_reference: string;
  check_in_date: string;
  check_out_date: string;
  room_number: string;
  guest_count: number;
  total_price: string;
  nights: number;
  created_at: string;
}

export async function getBookingInvoice(id: string | number): Promise<BookingInvoiceData> {
  const response = await api.get(`/bookings/${id}/invoice/`);
  const payload = unwrap<BookingInvoiceData>(response);
  if (payload) return payload;
  return (response.data as any)?.data ?? response.data;
}
