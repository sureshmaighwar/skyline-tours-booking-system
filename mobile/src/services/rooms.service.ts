/**
 * Rooms API: featured rooms and full listing with filters/pagination.
 */
import { addDays, eachDayOfInterval, format, parseISO } from "date-fns";
import axios from "axios";

import { roomsPath } from "@/constants/apiPaths";
import type { Room } from "@/shared";
import { getErrorMessage, withRetry } from "@/utils/errorHandler";
import { requireValidRoomId } from "@/utils/roomId";

import { api } from "./api";
import { reservationsService } from "./reservations.service";

/** Normalize `images` from API (objects with `image_url`) to URL strings for galleries. */
export function roomImageUrlList(room: Pick<Room, "images"> | null | undefined): string[] {
  const imgs = room?.images;
  if (!imgs?.length) return [];
  return imgs
    .map((x) => (typeof x === "string" ? x : (x as { image_url?: string }).image_url))
    .filter((u): u is string => Boolean(u && String(u).trim()));
}

/** Stable dependency for useMemo so gallery URLs do not churn when React Query replaces `room` by reference. */
export function roomImagesFingerprint(room: Pick<Room, "images"> | null | undefined): string {
  return roomImageUrlList(room).join("\u0001");
}

/** Public endpoint: no auth required. Use skipAuth to avoid 401 when token is expired. */
export async function getFeaturedRooms(): Promise<Room[]> {
  const res = await api.get<Room[] | { results?: Room[]; success?: boolean; data?: Room[] }>(
    roomsPath("featured/"),
    {
    skipAuth: true,
  } as any
  );
  const data = res.data as any;
  const raw = data?.success !== undefined && data?.data != null ? data.data : data;
  if (Array.isArray(raw)) return raw;
  if (raw?.results) return raw.results;
  return [];
}

export interface GetRoomsParams {
  page?: number;
  page_size?: number;
  search?: string;
  /** Comma-separated room types (e.g. apartment,suite) or numeric id for django-filter */
  room_type?: string | number;
  min_price?: number;
  max_price?: number;
  is_available?: boolean;
  floor_number?: number;
  /** Comma-separated amenity ids or names */
  amenities?: string;
  check_in?: string;
  check_out?: string;
  adults?: number;
  children?: number;
  /** Backend ordering: price_per_night, room_number, -id, etc. */
  ordering?: string;
}

export interface GetRoomsResponse {
  results: Room[];
  count: number;
}

export async function getRooms(
  params: GetRoomsParams = {},
  options?: { skipAuth?: boolean }
): Promise<GetRoomsResponse> {
  const query: Record<string, string | number | undefined> = {};
  if (params.page != null) query.page = params.page;
  if (params.page_size != null) query.page_size = params.page_size;
  if (params.search) query.search = params.search;
  if (params.room_type != null && params.room_type !== "") query.room_type = params.room_type;
  if (params.min_price != null) query.min_price = params.min_price;
  if (params.max_price != null) query.max_price = params.max_price;
  if (params.is_available != null) query.is_available = params.is_available ? "true" : "false";
  if (params.floor_number != null) query.floor_number = params.floor_number;
  if (params.amenities) query.amenities = params.amenities;
  if (params.check_in) query.check_in = params.check_in;
  if (params.check_out) query.check_out = params.check_out;
  if (params.adults != null) query.adults = params.adults;
  if (params.children != null) query.children = params.children;
  if (params.ordering) query.ordering = params.ordering;

  const res = await api.get<GetRoomsResponse | Room[] | { success?: boolean; data?: GetRoomsResponse }>(
    roomsPath(),
    { params: query, ...(options?.skipAuth ? { skipAuth: true } : {}) } as any
  );
  const data = res.data as any;
  // Backend wraps list in { success, data: { results, count?, next, previous } }
  const raw = data?.success !== undefined && data?.data != null ? data.data : data;
  if (Array.isArray(raw)) {
    return { results: raw, count: raw.length };
  }
  const results = raw?.results ?? [];
  const count = raw?.count ?? results.length;
  return { results, count };
}

/** Room detail with optional rating, review_count, view_type */
export interface RoomDetail extends Room {
  rating?: number;
  review_count?: number;
  view_type?: string;
  cleaning_fee?: number;
  service_fee?: number;
  min_stay_nights?: number;
  cancellation_summary?: string;
  room_size_sqft?: number;
  /** Legacy / alternate API key for square footage */
  size_sqft?: number;
  description?: string | null;
  /** Per-day rows from GET room detail (same as /availability/); use when nested availability URL 404s. */
  availability_calendar?: AvailabilityDay[];
}

export async function getRoomById(id: string | number): Promise<RoomDetail> {
  requireValidRoomId(id);
  const res = await api.get<RoomDetail | { success?: boolean; data?: RoomDetail }>(roomsPath(`${id}/`));
  const data = res.data as any;
  if (data?.success !== undefined && data?.data != null) return data.data as RoomDetail;
  return data as RoomDetail;
}

export interface AvailabilityDay {
  date: string;
  available: boolean;
  price?: number;
  status?: "available" | "booked" | "limited";
}

function parseAvailabilityResponseBody(resData: unknown): AvailabilityDay[] {
  const data = resData as any;
  const raw = data?.success !== undefined && data?.data != null ? data.data : data;
  if (Array.isArray(raw)) {
    return raw.map((d: unknown) => {
      const o = d as Record<string, unknown>;
      const date = typeof o.date === "string" ? o.date : (o.date_string as string) ?? "";
      const status = (o.status as AvailabilityDay["status"]) ?? (o.available === true ? "available" : o.available === false ? "booked" : "available");
      return { date, available: status === "available", price: o.price as number | undefined, status };
    });
  }
  const obj = raw as {
    results?: unknown[];
    dates?: unknown[];
    check_in?: string;
    check_out?: string;
    available?: boolean;
  };
  const arr = obj?.results ?? obj?.dates ?? [];
  if (arr.length > 0) {
    return arr.map((d: unknown) => {
      const o = d as Record<string, unknown>;
      const date = typeof o.date === "string" ? o.date : (o.date_string as string) ?? "";
      const status = (o.status as AvailabilityDay["status"]) ?? (o.available === true ? "available" : "booked");
      return { date, available: status === "available", price: o.price as number | undefined, status };
    });
  }
  const checkIn = obj?.check_in;
  const checkOut = obj?.check_out;
  const available = obj?.available === true;
  if (typeof checkIn === "string" && typeof checkOut === "string") {
    const start = parseISO(checkIn);
    const endExclusive = parseISO(checkOut);
    if (Number.isNaN(start.getTime()) || Number.isNaN(endExclusive.getTime())) {
      return [];
    }
    const lastNight = addDays(endExclusive, -1);
    if (lastNight < start) {
      return [];
    }
    return eachDayOfInterval({ start, end: lastNight }).map((d) => ({
      date: format(d, "yyyy-MM-dd"),
      available,
      status: (available ? "available" : "booked") as AvailabilityDay["status"],
    }));
  }
  return [];
}

/**
 * GET room availability for a range. Tries with and without trailing slash (some reverse proxies
 * only match one form).
 */
export async function getRoomAvailability(
  id: string | number,
  params?: { check_in?: string; check_out?: string }
): Promise<AvailabilityDay[]> {
  requireValidRoomId(id);
  const suffixes = [`${id}/availability/`, `${id}/availability`] as const;
  let last404: unknown;
  for (const suffix of suffixes) {
    try {
      const res = await api.get<unknown>(roomsPath(suffix), { params });
      return parseAvailabilityResponseBody(res.data);
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.status === 404) {
        last404 = e;
        continue;
      }
      throw e;
    }
  }
  throw last404 instanceof Error ? last404 : new Error("Room availability not found");
}

export interface Review {
  id: number;
  user_name: string;
  rating: number;
  comment: string;
  created_at: string;
  cleanliness?: number;
  accuracy?: number;
  communication?: number;
  location?: number;
  check_in?: number;
  value?: number;
}

export interface ReviewsResponse {
  results: Review[];
  count: number;
}

export async function getRoomReviews(
  id: string | number,
  page = 1
): Promise<ReviewsResponse> {
  requireValidRoomId(id);
  try {
    const { data } = await api.get<
      ReviewsResponse | Review[] | { success?: boolean; data?: ReviewsResponse }
    >(roomsPath(`${id}/reviews/`), {
      params: { page, page_size: 10 },
    });
    const body = data as any;
    const raw = body?.success !== undefined && body?.data != null ? body.data : body;
    if (Array.isArray(raw)) return { results: raw, count: raw.length };
    return {
      results: raw?.results ?? [],
      count: raw?.count ?? raw?.results?.length ?? 0,
    };
  } catch (err: any) {
    if (err?.response?.status === 404) {
      return { results: [], count: 0 };
    }
    throw err;
  }
}

export interface CreateReservationPayload {
  room: number;
  check_in: string;
  check_out: string;
  adults: number;
  children?: number;
  special_requests?: string;
  guest_name?: string;
  guest_email?: string;
  guest_phone?: string;
  /** National ID or passport — forwarded to `GuestReservationPayload` when guest fields are set. */
  guest_id_number?: string;
  agree_to_terms?: boolean;
  newsletter_subscription?: boolean;
}

export async function createReservation(payload: CreateReservationPayload): Promise<{
  id: number;
  reservation_reference: string;
}> {
  const guest =
    payload.guest_email && payload.guest_phone && payload.guest_name
      ? {
          full_name: payload.guest_name,
          email: payload.guest_email,
          phone: payload.guest_phone,
          guest_id_number: (payload.guest_id_number ?? "").trim(),
          agree_to_terms: payload.agree_to_terms ?? true,
          newsletter_subscription: payload.newsletter_subscription ?? true,
        }
      : undefined;
  const created = await reservationsService.create(
    {
      room: payload.room,
      check_in: payload.check_in,
      check_out: payload.check_out,
      adults: payload.adults,
      children: payload.children,
      special_requests: payload.special_requests,
    },
    guest
  );
  return { id: created.id, reservation_reference: created.reservation_reference };
}

export interface ListRoomsServiceFilters {
  is_available?: boolean;
  room_type?: number;
  /** Alias for `floor_number` (backend filter). */
  floor?: number;
  floor_number?: number;
  min_price?: number;
  max_price?: number;
}

function unwrapRoomPayload<T>(data: unknown): T {
  const d = data as { success?: boolean; data?: T };
  if (d && typeof d === "object" && d.success !== undefined && d.data !== undefined) return d.data as T;
  return data as T;
}

export async function createRoom(data: Partial<Room>): Promise<RoomDetail> {
  const res = await api.post<unknown>(roomsPath("create/"), data);
  return unwrapRoomPayload<RoomDetail>(res.data);
}

export async function updateRoom(id: string | number, data: Partial<Room>): Promise<RoomDetail> {
  requireValidRoomId(id);
  const res = await api.put<unknown>(roomsPath(`${id}/update/`), data);
  return unwrapRoomPayload<RoomDetail>(res.data);
}

export async function deleteRoom(id: string | number): Promise<unknown> {
  requireValidRoomId(id);
  const res = await api.delete<unknown>(roomsPath(`${id}/delete/`));
  return unwrapRoomPayload(res.data);
}

export const roomsService = {
  getFeaturedRooms,
  getRooms,
  /** Filters aligned with `RoomFilter` (maps `floor` → `floor_number`). */
  getAll: async (filters?: ListRoomsServiceFilters): Promise<GetRoomsResponse> => {
    return getRooms({
      is_available: filters?.is_available,
      room_type: filters?.room_type,
      floor_number: filters?.floor_number ?? filters?.floor,
      min_price: filters?.min_price,
      max_price: filters?.max_price,
    });
  },
  getRoomById,
  getById: getRoomById,
  create: createRoom,
  update: updateRoom,
  delete: deleteRoom,
  getRoomAvailability,
  getRoomReviews,
  createReservation,
  roomImageUrlList,
};

