/**
 * Rooms API: featured rooms and full listing with filters/pagination.
 */
import { api } from "./api";
import type { Room } from "@/shared";

export async function getFeaturedRooms(): Promise<Room[]> {
  const res = await api.get<Room[] | { results?: Room[]; success?: boolean; data?: Room[] }>("/rooms/featured/");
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
  /** Comma-separated room types (e.g. apartment,suite) or single type */
  room_type?: string;
  min_price?: number;
  max_price?: number;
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

export async function getRooms(params: GetRoomsParams = {}): Promise<GetRoomsResponse> {
  const query: Record<string, string | number | undefined> = {};
  if (params.page != null) query.page = params.page;
  if (params.page_size != null) query.page_size = params.page_size;
  if (params.search) query.search = params.search;
  if (params.room_type) query.room_type = params.room_type;
  if (params.min_price != null) query.min_price = params.min_price;
  if (params.max_price != null) query.max_price = params.max_price;
  if (params.amenities) query.amenities = params.amenities;
  if (params.check_in) query.check_in = params.check_in;
  if (params.check_out) query.check_out = params.check_out;
  if (params.adults != null) query.adults = params.adults;
  if (params.children != null) query.children = params.children;
  if (params.ordering) query.ordering = params.ordering;

  const res = await api.get<GetRoomsResponse | Room[] | { success?: boolean; data?: GetRoomsResponse }>("/rooms/", { params: query });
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
}

export async function getRoomById(id: string | number): Promise<RoomDetail> {
  const res = await api.get<RoomDetail | { success?: boolean; data?: RoomDetail }>(`/rooms/${id}/`);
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

export async function getRoomAvailability(
  id: string | number,
  params?: { check_in?: string; check_out?: string }
): Promise<AvailabilityDay[]> {
  const res = await api.get<unknown>(`/rooms/${id}/availability/`, { params });
  const data = res.data as any;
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
  // Single range response: { available, check_in, check_out } → one entry per day for calendar
  const checkIn = obj?.check_in;
  const checkOut = obj?.check_out;
  const available = obj?.available === true;
  if (typeof checkIn === "string" && typeof checkOut === "string") {
    const out: AvailabilityDay[] = [];
    const start = new Date(checkIn);
    const end = new Date(checkOut);
    for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
      out.push({
        date: d.toISOString().split("T")[0],
        available,
        status: available ? "available" : "booked",
      });
    }
    return out;
  }
  return [];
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
  try {
    const { data } = await api.get<ReviewsResponse | Review[]>(`/rooms/${id}/reviews/`, {
      params: { page, page_size: 10 },
    });
    if (Array.isArray(data)) return { results: data, count: data.length };
    return { results: data.results ?? [], count: (data as ReviewsResponse).count ?? 0 };
  } catch (err: any) {
    if (err?.response?.status === 404) {
      return { results: [], count: 0 };
    }
    throw err;
  }
}

export interface CreateBookingPayload {
  room: number;
  check_in_date: string;
  check_out_date: string;
  adults: number;
  children?: number;
  special_requests?: string;
}

export async function createBooking(payload: CreateBookingPayload): Promise<{ id: number | string; booking_reference: string }> {
  const body = {
    room: payload.room,
    check_in_date: payload.check_in_date,
    check_out_date: payload.check_out_date,
    guest_count: (payload.adults ?? 0) + (payload.children ?? 0),
    special_requests: payload.special_requests ?? undefined,
  };
  const response = await api.post("/bookings/", body);
  const raw = response.data as any;
  const data = raw?.success !== undefined && raw?.data !== undefined ? raw.data : raw;
  return { id: data?.id ?? data?.uuid, booking_reference: data?.booking_reference ?? "" };
}

