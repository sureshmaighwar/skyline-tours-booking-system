/**
 * Reservations API — `/api/reservations/`. Responses use `{ success, data?, message? }`; unwrap to `data`.
 */
import { reservationsPath } from "@/constants/apiPaths";
import type { Reservation, ReservationWithRoom } from "@/lib/types";
import { getErrorMessage, withRetry } from "@/utils/errorHandler";

function rethrowWithCause(error: unknown): never {
  const msg = getErrorMessage(error);
  throw new Error(msg, { cause: error });
}
import { reservationReferenceFromId } from "@/utils/reservationDisplay";

import { api } from "./api";

export type { Reservation, ReservationWithRoom } from "@/lib/types";

export interface GetReservationsParams {
  page?: number;
  page_size?: number;
  reservation_status?: "all" | "upcoming" | "completed" | "cancelled" | "canceled" | "confirmed";
  search?: string;
  date_from?: string;
  date_to?: string;
}

export interface PaginatedReservations {
  results: ReservationWithRoom[];
  count: number;
  next: string | null;
  previous: string | null;
}

type ApiEnvelope<T> = { success?: boolean; data?: T; message?: string };
type ApiResponseLike<T> = { data?: ApiEnvelope<T> | T };

function unwrap<T>(response: ApiResponseLike<T>): T | undefined {
  const body = response.data as Record<string, unknown> | undefined;
  if (!body) return undefined;
  if (body.success !== undefined && body.data !== undefined) return body.data as T;
  return body as T;
}

export interface ReservationInvoiceData {
  reservation_reference: string;
  check_in: string;
  check_out: string;
  room_number: string;
  total_payment: string;
  nights: number;
}

export interface CreateReservationPayload {
  room: number | string;
  check_in: string;
  check_out: string;
  adults: number;
  children?: number;
  special_requests?: string;
  platform_id?: number | null;
}

export interface GuestReservationPayload {
  full_name: string;
  email: string;
  phone: string;
  address?: string;
  agree_to_terms: boolean;
  newsletter_subscription?: boolean;
  /** National ID or passport — required by API for guest bookings (min 5 characters). */
  guest_id_number: string;
}

export interface StaffReservationUpdatePayload {
  platform_id?: number | null;
  check_in?: string;
  check_out?: string;
  total_payment?: number | string;
  actually_paid?: number | string;
  confirmed?: boolean;
  confirmation_date?: string | null;
  confirmed_by?: string | null;
  canceled?: boolean;
  cancelation_date?: string | null;
  canceled_by?: string | null;
  cancelation_reason?: string | null;
  cancelation_policy_rate?: number | string;
  hold?: boolean;
  holding_date?: string | null;
  held_by?: string | null;
}

export interface CreateReservationResult {
  id: number;
  reservation_reference: string;
  is_guest?: boolean;
  reservation: Reservation;
}

/** Map one "full name" field to API guest_first_name / guest_last_name (required for anonymous bookings). */
function guestNamesFromFullName(fullName: string): { guest_first_name: string; guest_last_name: string } {
  const s = fullName.trim().replace(/\s+/g, " ");
  if (!s) return { guest_first_name: "", guest_last_name: "" };
  const i = s.indexOf(" ");
  if (i === -1) {
    return { guest_first_name: s, guest_last_name: s };
  }
  const first = s.slice(0, i);
  const last = s.slice(i + 1).trim();
  return { guest_first_name: first, guest_last_name: last || first };
}

function buildCreateBody(
  data: CreateReservationPayload,
  guest?: GuestReservationPayload
): Record<string, unknown> {
  const roomRef = String(data.room).trim();
  const body: Record<string, unknown> = {
    ...(roomRef && /^\d+$/.test(roomRef) ? { room: Number(roomRef) } : { room_id: roomRef }),
    check_in: data.check_in,
    check_out: data.check_out,
    guest_count: Math.max(1, (data.adults ?? 0) + (data.children ?? 0)),
    special_requests: data.special_requests ?? undefined,
  };
  if (data.platform_id !== undefined) body.platform_id = data.platform_id;
  if (guest) {
    const trimmedName = guest.full_name.trim();
    body.guest_name = trimmedName;
    const { guest_first_name, guest_last_name } = guestNamesFromFullName(trimmedName);
    body.guest_first_name = guest_first_name;
    body.guest_last_name = guest_last_name;
    body.guest_email = guest.email.trim().toLowerCase();
    body.guest_phone = guest.phone.trim();
    body.guest_address = guest.address?.trim() || "";
    body.guest_id_number = (guest.guest_id_number || "").trim();
    body.agree_to_terms = guest.agree_to_terms;
    body.newsletter_subscription = guest.newsletter_subscription ?? true;
  }
  return body;
}

function coalesceId(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === "number" && !Number.isNaN(v)) return v;
  if (typeof v === "object" && v !== null && "id" in v) {
    const n = Number((v as { id: unknown }).id);
    return Number.isNaN(n) ? null : n;
  }
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

function normalizeReservation(raw: unknown): Reservation {
  const r = raw as Record<string, unknown>;
  const roomId =
    coalesceId(r.room_id) ??
    coalesceId(r.room) ??
    0;
  const userId = r.user_id !== undefined ? coalesceId(r.user_id) : coalesceId(r.user);
  const platformId = r.platform_id !== undefined ? coalesceId(r.platform_id) : coalesceId(r.platform);
  return {
    id: Number(r.id),
    user: userId,
    user_name: (r.user_name as string | null) ?? null,
    room: roomId,
    room_number: String(r.room_number ?? ""),
    room_name: (r.room_name as string | null) ?? null,
    platform: platformId,
    platform_name: (r.platform_name as string | null) ?? null,
    creation_date: String(r.creation_date ?? r.created_at ?? ""),
    check_in: String(r.check_in ?? ""),
    check_out: String(r.check_out ?? ""),
    notes: (r.notes as string | null) ?? null,
    total_payment: Number(r.total_payment ?? 0),
    actually_paid: Number(r.actually_paid ?? 0),
    confirmed: Boolean(r.confirmed),
    confirmation_date: (r.confirmation_date as string | null) ?? null,
    confirmed_by: (r.confirmed_by as string | null) ?? null,
    cancelation_reason: coalesceId(r.cancelation_reason),
    cancelation_reason_text: (r.cancelation_reason_text as string | null) ?? null,
    canceled: Boolean(r.canceled),
    cancelation_date: (r.cancelation_date as string | null) ?? null,
    canceled_by: (r.canceled_by as string | null) ?? null,
    cancelation_note: (r.cancelation_note as string | null) ?? null,
    cancelation_policy_rate: Number(r.cancelation_policy_rate ?? 1),
    hold: Boolean(r.hold),
    holding_date: (r.holding_date as string | null) ?? null,
    held_by: (r.held_by as string | null) ?? null,
    created_at: String(r.created_at ?? ""),
    updated_at: String(r.updated_at ?? ""),
    guest_email: (r.guest_email as string | null) ?? null,
    guest_phone: (r.guest_phone as string | null) ?? null,
    guest_first_name: (r.guest_first_name as string | null) ?? null,
    guest_last_name: (r.guest_last_name as string | null) ?? null,
    newsletter_subscribed: r.newsletter_subscribed as boolean | undefined,
    is_guest_booking: r.is_guest_booking as boolean | undefined,
    ota_source: (r.ota_source as string | null | undefined) ?? null,
    ota_reservation_id: (r.ota_reservation_id as string | null | undefined) ?? null,
    ota_extranet_url: (r.ota_extranet_url as string | null | undefined) ?? null,
    ota_property_name: (r.ota_property_name as string | null | undefined) ?? null,
    ota_room_label: (r.ota_room_label as string | null | undefined) ?? null,
    user_id: userId,
    room_id: roomId,
    platform_id: platformId,
  };
}

async function fetchReservationById(id: string | number): Promise<ReservationWithRoom> {
  const response = await withRetry(() => api.get(reservationsPath(`${id}/`)), { retries: 1 });
  const payload = unwrap<ReservationWithRoom>(response);
  if (payload) return payload as ReservationWithRoom;
  return response.data as ReservationWithRoom;
}

export interface QuickCreateReservationBody {
  room_id: number;
  check_in: string;
  check_out: string;
  total_payment: number;
  platform_id?: number | null;
  notes?: string;
  user_id?: number | null;
}

export const reservationsService = {
  getAll: async (filters: GetReservationsParams = {}): Promise<PaginatedReservations> => {
    const query: Record<string, string | number | undefined> = {};
    if (filters.page != null) query.page = filters.page;
    if (filters.page_size != null) query.page_size = filters.page_size;
    if (filters.search) query.search = filters.search;
    if (filters.date_from) query.date_from = filters.date_from;
    if (filters.date_to) query.date_to = filters.date_to;
    const st = filters.reservation_status;
    if (st && st !== "all") {
      query.reservation_status = st === "canceled" ? "cancelled" : st;
    }
    try {
      const response = await withRetry(
        () => api.get(reservationsPath(), { params: query }),
        { retries: 1 }
      );
      const payload =
        unwrap<PaginatedReservations>(response) ?? (response.data as PaginatedReservations);
      if (payload && "results" in payload) {
        return {
          results: (payload.results ?? []) as ReservationWithRoom[],
          count: payload.count ?? payload.results?.length ?? 0,
          next: payload.next ?? null,
          previous: payload.previous ?? null,
        };
      }
      const results = Array.isArray(payload) ? (payload as ReservationWithRoom[]) : [];
      return { results, count: results.length, next: null, previous: null };
    } catch (error) {
      rethrowWithCause(error);
    }
  },

  getById: async (id: string | number): Promise<ReservationWithRoom> => {
    try {
      const response = await withRetry(() => api.get(reservationsPath(`${id}/`)), { retries: 1 });
      const payload = unwrap<ReservationWithRoom>(response);
      if (payload) return payload as ReservationWithRoom;
      return response.data as ReservationWithRoom;
    } catch (error) {
      rethrowWithCause(error);
    }
  },

  create: async (
    data: CreateReservationPayload,
    guest?: GuestReservationPayload
  ): Promise<CreateReservationResult> => {
    try {
      const response = await withRetry(
        () => api.post(reservationsPath(), buildCreateBody(data, guest)),
        { retries: 1 }
      );
      const raw = unwrap<unknown>(response) ?? response.data;
      const obj = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
      const resPayload = (obj.reservation as Record<string, unknown>) ?? obj;
      const id = Number(resPayload.id ?? obj.id);
      const reservation = normalizeReservation(resPayload);
      return {
        id,
        reservation_reference: reservationReferenceFromId(id),
        is_guest: !!guest,
        reservation,
      };
    } catch (error) {
      rethrowWithCause(error);
    }
  },

  createQuick: async (body: QuickCreateReservationBody): Promise<CreateReservationResult> => {
    try {
      const response = await withRetry(
        () => api.post(reservationsPath("create/"), body),
        { retries: 1 }
      );
      const raw = unwrap<unknown>(response) ?? response.data;
      const obj = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
      const resPayload = (obj.reservation as Record<string, unknown> | undefined) ?? obj;
      const id = Number(resPayload.id);
      const reservation = normalizeReservation(resPayload);
      return {
        id,
        reservation_reference: reservationReferenceFromId(id),
        is_guest: false,
        reservation,
      };
    } catch (error) {
      rethrowWithCause(error);
    }
  },

  update: async (id: string | number, data: StaffReservationUpdatePayload): Promise<Reservation> => {
    try {
      const response = await withRetry(
        () => api.patch(reservationsPath(`${id}/`), data),
        { retries: 1 }
      );
      const payload = unwrap<unknown>(response) ?? response.data;
      if (payload && typeof payload === "object") {
        return normalizeReservation(payload);
      }
      return normalizeReservation(response.data);
    } catch (error) {
      rethrowWithCause(error);
    }
  },

  cancel: async (id: string | number, cancelation_note?: string): Promise<ReservationWithRoom> => {
    try {
      await withRetry(
        () =>
          api.post(reservationsPath(`${id}/cancel/`), {
            cancelation_note: cancelation_note ?? "",
          }),
        { retries: 1 }
      );
      return await fetchReservationById(id);
    } catch (error) {
      rethrowWithCause(error);
    }
  },

  confirm: async (id: string | number, transactionId: string): Promise<Reservation> => {
    try {
      const response = await withRetry(
        () => api.post(reservationsPath(`${id}/confirm/`), { transaction_id: transactionId }),
        { retries: 1 }
      );
      const payload = unwrap<unknown>(response) ?? response.data;
      return normalizeReservation(payload);
    } catch (error) {
      rethrowWithCause(error);
    }
  },

  hold: async (id: string | number, heldBy?: string): Promise<Reservation> => {
    try {
      const response = await withRetry(
        () => api.post(reservationsPath(`${id}/hold/`), { held_by: heldBy ?? "" }),
        { retries: 1 }
      );
      const payload = unwrap<unknown>(response) ?? response.data;
      return normalizeReservation(payload);
    } catch (error) {
      rethrowWithCause(error);
    }
  },

  releaseHold: async (id: string | number): Promise<Reservation> => {
    try {
      const response = await withRetry(
        () => api.post(reservationsPath(`${id}/release_hold/`), {}),
        { retries: 1 }
      );
      const payload = unwrap<unknown>(response) ?? response.data;
      return normalizeReservation(payload);
    } catch (error) {
      rethrowWithCause(error);
    }
  },
};

export async function getReservationInvoice(id: string | number): Promise<ReservationInvoiceData> {
  try {
    const response = await withRetry(() => api.get(reservationsPath(`${id}/invoice/`)), {
      retries: 1,
    });
    const payload = unwrap<ReservationInvoiceData>(response);
    if (payload) return payload;
    return (response.data as { data?: ReservationInvoiceData }).data ?? (response.data as ReservationInvoiceData);
  } catch (error) {
    rethrowWithCause(error);
  }
}

export async function linkGuestReservationToAccount(input: {
  reservation_reference: string;
  guest_email: string;
}): Promise<{ linked: boolean; reservation_reference: string; reservation?: Reservation }> {
  try {
    const response = await withRetry(
      () =>
        api.post(reservationsPath("link-account/"), {
          reservation_reference: input.reservation_reference,
          guest_email: input.guest_email,
        }),
      { retries: 1 }
    );
    const data =
      unwrap<{
        linked?: boolean;
        reservation_reference?: string;
        reservation?: unknown;
      }>(response) ?? (response.data as { data?: unknown }).data;
    const d = data as {
      linked?: boolean;
      reservation_reference?: string;
      reservation?: unknown;
    };
    return {
      linked: !!d?.linked,
      reservation_reference: d?.reservation_reference ?? input.reservation_reference,
      reservation: d?.reservation ? normalizeReservation(d.reservation) : undefined,
    };
  } catch (error) {
    rethrowWithCause(error);
  }
}
