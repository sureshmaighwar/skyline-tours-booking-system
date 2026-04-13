/**
 * Guest checkout — POST /api/reservations/ without JWT (same as reservations create).
 * Collect email, phone, ID/passport, and name at end of flow; newsletter is optional (default on).
 */
import { reservationsPath } from "@/constants/apiPaths";
import { getErrorMessage, withRetry } from "@/utils/errorHandler";

import { api } from "./api";

export interface GuestBookingData {
  room: number | string;
  check_in: string;
  check_out: string;
  guest_first_name: string;
  guest_last_name: string;
  guest_email: string;
  guest_phone: string;
  guest_id_number: string;
  /** Optional: full name instead of first + last (backend accepts either). */
  guest_name?: string;
  guest_count?: number;
  platform_id?: number | null;
  special_requests?: string;
  agree_to_terms: boolean;
  newsletter_subscribed?: boolean;
}

type ApiEnvelope<T> = { success?: boolean; data?: T; message?: string };

function unwrap<T>(body: unknown): T | undefined {
  if (!body || typeof body !== "object") return undefined;
  const o = body as ApiEnvelope<T>;
  if (o.success !== undefined && o.data !== undefined) return o.data;
  return body as T;
}

function buildBody(data: GuestBookingData): Record<string, unknown> {
  const roomRef = String(data.room).trim();
  const newsletter =
    data.newsletter_subscribed !== undefined ? data.newsletter_subscribed : true;
  const body: Record<string, unknown> = {
    ...(roomRef && /^\d+$/.test(roomRef) ? { room: Number(roomRef) } : { room_id: roomRef }),
    check_in: data.check_in,
    check_out: data.check_out,
    guest_count: Math.max(1, data.guest_count ?? 1),
    guest_email: data.guest_email.trim().toLowerCase(),
    guest_phone: data.guest_phone.trim(),
    guest_id_number: data.guest_id_number.trim(),
    guest_first_name: data.guest_first_name.trim(),
    guest_last_name: data.guest_last_name.trim(),
    agree_to_terms: data.agree_to_terms,
    newsletter_subscribed: newsletter,
    newsletter_subscription: newsletter,
  };
  if (data.guest_name?.trim()) body.guest_name = data.guest_name.trim();
  if (data.platform_id !== undefined) body.platform_id = data.platform_id;
  if (data.special_requests?.trim()) body.special_requests = data.special_requests.trim();
  return body;
}

export const guestBookingService = {
  async createBooking(data: GuestBookingData): Promise<unknown> {
    try {
      const response = await withRetry(
        () =>
          api.post(reservationsPath(), buildBody(data), {
            skipAuth: true,
          }),
        { retries: 1 }
      );
      return unwrap(response.data) ?? response.data;
    } catch (e) {
      throw new Error(getErrorMessage(e));
    }
  },

  async linkToAccount(reservationReference: string, guestEmail: string): Promise<unknown> {
    try {
      const response = await withRetry(
        () =>
          api.post(
            reservationsPath("link-account/"),
            {
              reservation_reference: reservationReference,
              guest_email: guestEmail.trim().toLowerCase(),
            },
            { retries: 1 }
          ),
        { retries: 1 }
      );
      return unwrap(response.data) ?? response.data;
    } catch (e) {
      throw new Error(getErrorMessage(e));
    }
  },
};
