/**
 * Admin dashboard API — stats, reservations, rooms, customers, user types, reports, settings.
 * All under /api/admin/. Responses are { success, data }; unwrap to `data`.
 */
import { Platform, Share } from "react-native";

import { api } from "./api";

const ADMIN = "/admin";
const ADMIN_RESERVATIONS = `${ADMIN}/reservations`;

/** System-health endpoints can block on Redis/cache; avoid false timeouts in the admin UI. */
const SYSTEM_HEALTH_TIMEOUT_MS = 45000;

function unwrap<T>(res: { data?: { success?: boolean; data?: T } }): T | undefined {
  const body = res.data as any;
  if (!body) return undefined;
  if (body.success !== undefined && body.data !== undefined) return body.data as T;
  return body as T;
}

export interface DashboardStats {
  total_rooms: number;
  /** Legacy API field; prefer `todays_reservations`. */
  todays_bookings?: number;
  todays_reservations?: number;
  occupancy_rate: number;
  revenue: string | number;
  cache_status?: string;
}

export interface ReservationTrendPoint {
  date: string;
  count: number;
}

export interface RevenueTrendPoint {
  month: string;
  year: number;
  month_number: number;
  revenue: string;
  count: number;
}

export interface OccupancyByRoomType {
  room_type_id: number;
  room_type_code: string;
  room_type_name: string;
  total_rooms: number;
  room_nights_available: number;
  room_nights_booked: number;
  occupancy_rate: number;
}

export interface TodayStats {
  check_ins: number;
  check_outs: number;
  new_bookings?: number;
  new_reservations?: number;
}

function normalizeDashboardStats(raw: DashboardStats | undefined): DashboardStats {
  const r = raw ?? {
    total_rooms: 0,
    occupancy_rate: 0,
    revenue: 0,
  };
  const tr = r.todays_reservations ?? r.todays_bookings ?? 0;
  const rev = r.revenue;
  return {
    ...r,
    todays_reservations: tr,
    todays_bookings: r.todays_bookings ?? tr,
    revenue: typeof rev === "number" ? rev : String(rev ?? "0"),
  };
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const res = await api.get(`${ADMIN}/stats/`);
  const data = unwrap<DashboardStats>(res);
  return normalizeDashboardStats(data);
}

export async function getReservationsTrend(): Promise<{ trend: ReservationTrendPoint[] }> {
  const res = await api.get(`${ADMIN}/stats/reservations-trend/`);
  const data = unwrap<{ trend: ReservationTrendPoint[] }>(res);
  return data ?? { trend: [] };
}

export async function getRevenueTrend(): Promise<{ trend: RevenueTrendPoint[] }> {
  const res = await api.get(`${ADMIN}/stats/revenue-trend/`);
  const data = unwrap<{ trend: RevenueTrendPoint[] }>(res);
  return data ?? { trend: [] };
}

export async function getOccupancyRate(): Promise<{
  by_room_type: OccupancyByRoomType[];
  overall_occupancy_rate: number;
}> {
  const res = await api.get(`${ADMIN}/stats/occupancy-rate/`);
  const data = unwrap<{ by_room_type: OccupancyByRoomType[]; overall_occupancy_rate: number }>(res);
  return data ?? { by_room_type: [], overall_occupancy_rate: 0 };
}

export async function getTodayStats(): Promise<TodayStats> {
  const res = await api.get(`${ADMIN}/stats/today/`);
  const data = unwrap<TodayStats>(res);
  const d = data ?? { check_ins: 0, check_outs: 0 };
  const nr = d.new_reservations ?? d.new_bookings ?? 0;
  return { ...d, new_reservations: nr, new_bookings: d.new_bookings ?? nr };
}

// --------------- Admin reservations (public.reservation) ---------------

export interface AdminReservationRoom {
  id?: number;
  room_number?: string;
  room_name?: string;
  room_type?: unknown;
  price_per_night?: string | number;
}

export interface AdminReservationUser {
  id: number;
  email: string;
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  phone?: string;
  nationality?: string | null;
}

/** Mirrors `AdminReservationReadSerializer` (backend). */
export interface AdminReservation {
  id: number;
  user_id: number | null;
  room_id: number;
  platform_id: number | null;
  check_in: string;
  check_out: string;
  total_payment: string | number;
  actually_paid: string | number;
  confirmed: boolean;
  confirmation_date: string | null;
  confirmed_by: string | null;
  canceled: boolean;
  cancelation_date: string | null;
  canceled_by: string | null;
  cancelation_reason: string | null;
  cancelation_policy_rate: string | number;
  hold: boolean;
  holding_date: string | null;
  held_by: string | null;
  /** DB ``creation_date`` (booked-on for imports is often ``ota_book_date`` in meta). */
  creation_date?: string | null;
  room?: AdminReservationRoom | null;
  booking_reference?: string;
  reservation_reference?: string;
  check_in_date?: string;
  check_out_date?: string;
  total_price?: string | number;
  booking_status?: string;
  reservation_status?: string;
  payment_status?: string;
  user?: AdminReservationUser | null;
  /** Booking.com extranet import */
  ota_source?: string | null;
  ota_reservation_id?: string | null;
  ota_extranet_url?: string | null;
  ota_property_name?: string | null;
  ota_room_label?: string | null;
  /** Guest-notes meta from Booking.com ingest */
  ota_meal_plan?: string | null;
  ota_price_currency?: string | null;
  ota_commission_formatted?: string | null;
  ota_synced_at?: string | null;
  ota_charges?: Array<{
    name?: string;
    amount_flat?: number | null;
    currency?: string;
    excluded?: boolean;
    conditional?: boolean;
  }> | null;
  ota_adults?: string | null;
  ota_children?: string | null;
  ota_book_date?: string | null;
  ota_length_of_stay?: string | null;
  ota_guest_country?: string | null;
  ota_guest_address?: string | null;
  ota_total_price_formatted?: string | null;
  ota_booking_number_meta?: string | null;
  ota_booked_by?: string | null;
  ota_import_payment_status?: string | null;
  ota_import_payment_method?: string | null;
  ota_import_remarks?: string | null;
  ota_travel_purpose?: string | null;
  ota_device?: string | null;
  ota_persons?: string | null;
  ota_children_ages?: string | null;
  ota_commission_percent?: string | null;
  ota_commission_amount?: string | null;
  guest_email?: string | null;
  guest_phone?: string | null;
  guest_first_name?: string | null;
  guest_last_name?: string | null;
  guest_id_number?: string | null;
  is_guest_booking?: boolean;
  /** Staff manual entry (guest notes meta) */
  manual_payment_method?: string | null;
  arrival_time?: string | null;
  /** Plain-text guest requests (from notes JSON split); PATCH `special_requests` updates this. */
  special_requests?: string | null;
  /** From guest-notes meta; defaults to 1 when absent. */
  guest_count?: number;
}

/** POST /admin/reservations/ — staff-created reservation (walk-in / phone). */
export interface AdminReservationCreateBody {
  room_id: number;
  check_in: string;
  check_out: string;
  platform_id: number;
  guest_first_name: string;
  guest_last_name: string;
  guest_email?: string;
  guest_phone: string;
  guest_id_number: string;
  check_in_time?: string;
  payment_method: string;
  total_payment?: string;
  actually_paid?: string;
  mark_fully_paid?: boolean;
  confirmed?: boolean;
  special_requests?: string;
  guest_count?: number;
}

export interface AdminReservationsParams {
  page?: number;
  page_size?: number;
  /** confirmed | canceled | cancelled | hold | pending | completed */
  reservation_status?: string;
  /** Legacy alias; sent as `reservation_status` when `reservation_status` omitted. */
  booking_status?: string;
  payment_status?: string;
  ota_source?: string;
  /** When true, only reservations with a non-empty OTA source */
  has_ota?: boolean;
  room_id?: string | number;
  check_in_from?: string;
  check_in_to?: string;
  check_out_from?: string;
  check_out_to?: string;
  search?: string;
  ordering?: string;
}

export interface PaginatedData<T> {
  results: T[];
  count: number;
  next: string | null;
  previous: string | null;
}

function reservationListParams(params: AdminReservationsParams): Record<string, string | number | undefined> {
  const q: Record<string, string | number | undefined> = {};
  if (params.page != null) q.page = params.page;
  if (params.page_size != null) q.page_size = params.page_size;
  const st = params.reservation_status ?? params.booking_status;
  if (st) q.reservation_status = st;
  if (params.payment_status) q.payment_status = params.payment_status;
  if (params.ota_source) q.ota_source = params.ota_source;
  if (params.has_ota === true) q.has_ota = "true";
  if (params.room_id != null) q.room_id = params.room_id;
  if (params.check_in_from) q.check_in_from = params.check_in_from;
  if (params.check_in_to) q.check_in_to = params.check_in_to;
  if (params.check_out_from) q.check_out_from = params.check_out_from;
  if (params.check_out_to) q.check_out_to = params.check_out_to;
  if (params.search) q.search = params.search;
  if (params.ordering) q.ordering = params.ordering;
  return q;
}

async function fetchReservationPage(url: string, params: AdminReservationsParams): Promise<PaginatedData<AdminReservation>> {
  const res = await api.get(url, { params: reservationListParams(params) as Record<string, string | number | undefined> });
  const data = unwrap<PaginatedData<AdminReservation>>(res);
  if (data?.results) return data;
  const raw = (res.data as any)?.data ?? res.data;
  return {
    results: raw?.results ?? [],
    count: raw?.count ?? 0,
    next: raw?.next ?? null,
    previous: raw?.previous ?? null,
  };
}

export async function getAdminReservations(params: AdminReservationsParams = {}): Promise<PaginatedData<AdminReservation>> {
  return fetchReservationPage(`${ADMIN_RESERVATIONS}/`, params);
}

export async function getAdminReservationById(id: string): Promise<AdminReservation> {
  const res = await api.get(`${ADMIN_RESERVATIONS}/${id}/`);
  const data = unwrap<AdminReservation>(res);
  if (data) return data;
  return (res.data as any)?.data ?? res.data;
}

export async function createAdminReservation(body: AdminReservationCreateBody): Promise<AdminReservation> {
  const res = await api.post(`${ADMIN_RESERVATIONS}/`, body);
  const data = unwrap<AdminReservation>(res);
  if (data) return data;
  return (res.data as any)?.data ?? res.data;
}

/** PATCH /admin/reservations/{id}/ — same fields as create, all optional. */
export interface AdminReservationPatchBody {
  room_id?: number;
  platform_id?: number;
  check_in?: string;
  check_out?: string;
  guest_first_name?: string;
  guest_last_name?: string;
  guest_email?: string;
  guest_phone?: string;
  guest_id_number?: string;
  guest_count?: number;
  total_payment?: string;
  actually_paid?: string;
  payment_method?: string;
  check_in_time?: string;
  special_requests?: string;
}

export async function patchAdminReservation(id: string, body: AdminReservationPatchBody): Promise<AdminReservation> {
  const res = await api.patch(`${ADMIN_RESERVATIONS}/${id}/`, body);
  const data = unwrap<AdminReservation>(res);
  if (data) return data;
  return (res.data as any)?.data ?? res.data;
}

/** Public list under /api/rooms/platforms/ — used for source / OTA pickers. */
export async function getBookingPlatforms(): Promise<Array<{ id: number; name: string }>> {
  const res = await api.get("/rooms/platforms/");
  const raw = unwrap<unknown>(res);
  if (Array.isArray(raw)) return raw as Array<{ id: number; name: string }>;
  const o = raw as { results?: Array<{ id: number; name: string }> } | undefined;
  return o?.results ?? [];
}

export async function updateAdminReservationStatus(
  id: string,
  reservation_status: "confirmed" | "cancelled" | "completed"
): Promise<AdminReservation> {
  const body = { reservation_status };
  const res = await api.put(`${ADMIN_RESERVATIONS}/${id}/status/`, body);
  return unwrap<AdminReservation>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function cancelAdminReservation(id: string): Promise<AdminReservation> {
  return updateAdminReservationStatus(id, "cancelled");
}

export async function releaseAdminReservationHold(id: string): Promise<AdminReservation> {
  const res = await api.post(`${ADMIN_RESERVATIONS}/${id}/release-hold/`, {});
  return unwrap<AdminReservation>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function confirmAdminReservation(id: string): Promise<AdminReservation> {
  const res = await api.post(`${ADMIN_RESERVATIONS}/${id}/confirm/`, {});
  return unwrap<AdminReservation>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function refundAdminReservation(id: string): Promise<{ reservation?: AdminReservation; refund?: unknown }> {
  const res = await api.post(`${ADMIN_RESERVATIONS}/${id}/refund/`);
  const raw =
    unwrap<{ reservation?: AdminReservation; booking?: AdminReservation; refund?: unknown }>(res) ??
    (res.data as any)?.data ??
    res.data;
  return { reservation: raw?.reservation ?? raw?.booking, refund: raw?.refund };
}

export async function exportAdminReservations(
  format: "csv" | "excel" = "csv",
  params?: Record<string, string>
): Promise<Blob | ArrayBuffer | string> {
  const res = await api.get(`${ADMIN_RESERVATIONS}/export/`, {
    params: { format, ...params },
    responseType: Platform.OS === "web" ? "blob" : "arraybuffer",
  });
  return res.data;
}

/** Booking.com / extranet spreadsheet bulk import (preview → commit). */

/** One parsed row; keys match ``preview_column_keys`` from the server (all mapped fields). */
export type BookingComImportPreviewRow = Record<string, string>;

export interface BookingComImportPreviewResult {
  preview_id: string;
  filename: string;
  total_rows: number;
  preview_rows: BookingComImportPreviewRow[];
  /** Stable column order for the preview table (union of keys across preview rows). */
  preview_column_keys?: string[];
  warnings: string[];
  preview_row_cap: number;
  /** Server estimate of non-canceled rows (transaction log candidates). */
  estimated_transactions?: number;
  estimated_guest_rows?: number;
  /** Rough count of unique guest name + phone pairs (UI hint; actual users use get_or_create per Booking id). */
  estimated_users?: number;
}

export interface BookingComImportRowResult {
  row: number;
  booking_com_id: string;
  status: "created" | "updated" | "skipped" | "error";
  reservation_id?: number;
  detail?: string;
}

export interface BookingComImportCommitResult {
  created: number;
  updated: number;
  skipped?: number;
  errors: number;
  error_messages: string[];
  users_created?: number;
  transactions_created?: number;
  /** Existing ``TransactionLog`` rows updated from spreadsheet data. */
  transactions_synced?: number;
  transactions_deleted?: number;
  /** One entry per spreadsheet row (order matches row numbers). */
  row_results?: BookingComImportRowResult[];
}

export interface BookingComImportCommitOptions {
  create_users?: boolean;
  create_transactions?: boolean;
  /** When false, existing OTA reservation ids are left unchanged (skipped). */
  force?: boolean;
}

/** Django validates extension on the uploaded filename; ensure one is present. */
function ensureBookingImportFilename(name: string | undefined, mime: string): string {
  const trimmed = (name || "").trim() || "booking-export";
  if (/\.(xls|xlsx|csv|xlsm)$/i.test(trimmed)) {
    return trimmed.slice(0, 255);
  }
  const m = (mime || "").toLowerCase();
  if (m.includes("csv") || m.includes("comma-separated")) return `${trimmed}.csv`.slice(0, 255);
  if (m.includes("spreadsheetml") || m.includes("openxml")) return `${trimmed}.xlsx`.slice(0, 255);
  return `${trimmed}.xls`.slice(0, 255);
}

function assertAdminSuccess<T>(res: { data?: unknown }): T {
  const body = res.data as { success?: boolean; data?: T; message?: string } | undefined;
  if (body && body.success === false) {
    throw new Error(body.message || "Request failed");
  }
  if (body?.data === undefined || body?.data === null) {
    throw new Error("Invalid server response");
  }
  return body.data as T;
}

/**
 * Preview upload: pass a browser `File` (web drag/drop or `<input type="file">`), or native `{ uri, name, type }`.
 * On web, React Native's `{ uri }` object is converted via `fetch` → `Blob` because browsers ignore RN FormData shapes.
 */
export async function previewBookingComImport(
  file: File | { uri: string; name: string; type?: string }
): Promise<BookingComImportPreviewResult> {
  const form = new FormData();

  if (Platform.OS === "web") {
    if (typeof File !== "undefined" && file instanceof File) {
      const fn = ensureBookingImportFilename(file.name, file.type);
      form.append("file", file, fn);
    } else {
      const f = file as { uri: string; name: string; type?: string };
      const resp = await fetch(f.uri);
      if (!resp.ok) {
        throw new Error("Could not read the selected file. Try again or pick the file from Choose file.");
      }
      const blob = await resp.blob();
      const filename = ensureBookingImportFilename(f.name, blob.type || f.type || "");
      form.append("file", blob, filename);
    }
  } else if (typeof File !== "undefined" && file instanceof File) {
    form.append("file", file);
  } else {
    const f = file as { uri: string; name: string; type?: string };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    form.append("file", { uri: f.uri, name: f.name || "export.xls", type: f.type || "application/octet-stream" } as any);
  }

  const res = await api.post(`${ADMIN_RESERVATIONS}/import-booking-com-preview/`, form);
  return assertAdminSuccess<BookingComImportPreviewResult>(res);
}

export async function commitBookingComImport(
  previewId: string,
  options?: BookingComImportCommitOptions
): Promise<BookingComImportCommitResult> {
  const res = await api.post(`${ADMIN_RESERVATIONS}/import-booking-com-commit/`, {
    preview_id: previewId,
    create_users: options?.create_users ?? true,
    create_transactions: options?.create_transactions ?? true,
    force: options?.force ?? true,
  });
  return assertAdminSuccess<BookingComImportCommitResult>(res);
}

const ADMIN_OTA_ROOM_MAPPINGS = `${ADMIN}/ota-room-mappings`;

export interface AdminOtaRoomMapping {
  id: number;
  platform: number;
  platform_name?: string;
  match_substring: string;
  room: number;
  room_number?: string;
  priority: number;
}

export interface BookingPlatformRef {
  id: number;
  name: string;
}

export async function getBookingComPlatform(): Promise<BookingPlatformRef> {
  const res = await api.get(`${ADMIN_OTA_ROOM_MAPPINGS}/booking-platform/`);
  return assertAdminSuccess<BookingPlatformRef>(res);
}

export async function listOtaRoomMappings(params?: {
  page?: number;
  page_size?: number;
  platform_id?: number;
}): Promise<PaginatedData<AdminOtaRoomMapping>> {
  const res = await api.get(ADMIN_OTA_ROOM_MAPPINGS + "/", { params: params as Record<string, number | undefined> });
  const data = unwrap<PaginatedData<AdminOtaRoomMapping>>(res);
  if (data?.results) return data;
  const raw = (res.data as { data?: PaginatedData<AdminOtaRoomMapping> })?.data ?? res.data;
  return {
    results: raw?.results ?? [],
    count: raw?.count ?? 0,
    next: raw?.next ?? null,
    previous: raw?.previous ?? null,
  };
}

export async function createOtaRoomMapping(body: {
  platform: number;
  match_substring: string;
  room: number;
  priority?: number;
}): Promise<AdminOtaRoomMapping> {
  const res = await api.post(`${ADMIN_OTA_ROOM_MAPPINGS}/`, body);
  return assertAdminSuccess<AdminOtaRoomMapping>(res);
}

export async function deleteOtaRoomMapping(id: number): Promise<void> {
  const res = await api.delete(`${ADMIN_OTA_ROOM_MAPPINGS}/${id}/`);
  const body = res.data as { success?: boolean; message?: string } | undefined;
  if (body && body.success === false) {
    throw new Error(body.message || "Request failed");
  }
}

/** Trigger browser download (web) or share text snippet (native) for CSV/Excel exports. */
export async function downloadAdminExport(
  data: Blob | ArrayBuffer | string,
  filename: string,
  mime: string
): Promise<void> {
  if (Platform.OS === "web" && typeof document !== "undefined") {
    const blob =
      data instanceof Blob
        ? data
        : new Blob([data instanceof ArrayBuffer ? data : String(data)], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  let text: string;
  if (typeof data === "string") text = data;
  else if (data instanceof ArrayBuffer) text = new TextDecoder().decode(data);
  else text = await (data as Blob).text();
  await Share.share({ message: text.slice(0, 48000), title: filename });
}

// --------------- Admin Rooms ---------------

export interface AdminRoomsParams {
  page?: number;
  page_size?: number;
  status?: string;
  room_type?: string;
  floor_number?: number;
  search?: string;
  ordering?: string;
  is_available?: boolean;
  price_min?: number;
  price_max?: number;
  building?: number;
  capacity_min?: number;
}

export interface AdminRoomTypeRecord {
  id: number;
  type: string;
  default_price_usd?: string | number | null;
  description?: string;
  default_capacity?: number | null;
  default_area_m2?: string | number | null;
  default_floor_number?: number | null;
  sort_order?: number;
  room_count?: number;
  listed_room_count?: number;
}

export interface AdminBuildingRecord {
  id: number;
  building_name: string;
  building_number: string;
  area: number;
  address: string;
}

export interface AdminFloorRecord {
  id: number;
  building: number;
  building_name?: string;
  floor_number: number;
  label: string;
  is_active: boolean;
  sort_order: number;
}

export interface AdminAmenityRecord {
  id: number;
  name: string;
  code: string;
  description?: string;
  platform_flag?: string | null;
  sort_order?: number;
  is_active?: boolean;
  room_count?: number;
}

export type AdminAmenityPayload = Partial<
  Pick<AdminAmenityRecord, "name" | "code" | "description" | "platform_flag" | "sort_order" | "is_active">
> & { name?: string; code?: string };

export type AdminRoomTypePayload = Partial<
  Pick<
    AdminRoomTypeRecord,
    "type" | "default_price_usd" | "description" | "default_capacity" | "default_area_m2" | "default_floor_number" | "sort_order"
  >
> & { type?: string };

export interface RoomImportCatalogSummaryItem {
  label: string;
  qty: number;
  price_usd: string;
  room_type: string;
  prefix: string;
  capacity: number;
  sample_room_number: string;
}

export interface RoomImportPreviewResult {
  total_planned: number;
  created: number;
  updated: number;
  skipped: number;
  legacy_deactivated: number;
  non_catalog_deactivated?: number;
  import_token?: string;
  import_cache_ok?: boolean;
  parse_source?: "spreadsheet" | "default_fallback" | "unknown";
  catalog_summary?: RoomImportCatalogSummaryItem[];
  sample_rows?: Array<Record<string, unknown>>;
  rows?: Array<Record<string, unknown>>;
}

export async function getAdminRooms(params: AdminRoomsParams = {}): Promise<PaginatedData<any>> {
  const res = await api.get(`${ADMIN}/rooms/`, { params: params as Record<string, string | number | boolean | undefined> });
  const data = unwrap<PaginatedData<any>>(res);
  if (data?.results) return data;
  const raw = (res.data as any)?.data ?? res.data;
  return {
    results: raw?.results ?? [],
    count: raw?.count ?? 0,
    next: raw?.next ?? null,
    previous: raw?.previous ?? null,
  };
}

export async function getAdminRoomById(id: string): Promise<any> {
  const res = await api.get(`${ADMIN}/rooms/${id}/`);
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function updateAdminRoomStatus(id: string, status: string): Promise<any> {
  const res = await api.put(`${ADMIN}/rooms/${id}/status/`, { status });
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function bulkUpdateAdminRooms(
  room_ids: (string | number)[],
  action: string,
  extra?: { price?: string | number; room_type_id?: number }
): Promise<{ updated_count: number }> {
  const res = await api.post(`${ADMIN}/rooms/bulk-update/`, {
    room_ids: room_ids.map((id) => Number(id)),
    action,
    ...extra,
  });
  const data = unwrap<{ updated_count: number }>(res);
  return data ?? { updated_count: 0 };
}

export async function bulkDeleteAdminRooms(
  room_ids: (string | number)[],
  hard_delete = false
): Promise<{ deactivated: number; deleted: number; blocked: number[] }> {
  const res = await api.post(`${ADMIN}/rooms/bulk-delete/`, {
    room_ids: room_ids.map((id) => Number(id)),
    hard_delete,
  });
  return unwrap(res) ?? { deactivated: 0, deleted: 0, blocked: [] };
}

export async function getAdminRoomFloorOptions(): Promise<number[]> {
  const res = await api.get(`${ADMIN}/rooms/floor-options/`);
  const data = unwrap<number[]>(res) ?? (res.data as any)?.data;
  return Array.isArray(data) ? data : [];
}

export async function exportAdminRooms(params: AdminRoomsParams = {}): Promise<void> {
  const res = await api.get(`${ADMIN}/rooms/export/`, {
    params: params as Record<string, string | number | boolean | undefined>,
    responseType: "blob",
  });
  await downloadAdminExport(res.data, "rooms_inventory.csv", "text/csv");
}

export async function previewAdminRoomsImport(
  file: File | Blob,
  options: {
    skip_existing?: boolean;
    deactivate_legacy?: boolean;
    deactivate_non_catalog?: boolean;
    with_platform_prices?: boolean;
    replace_inventory?: boolean;
  } = {}
): Promise<RoomImportPreviewResult> {
  const form = new FormData();
  form.append("file", file as File);
  if (options.skip_existing !== undefined) form.append("skip_existing", String(options.skip_existing));
  if (options.deactivate_legacy !== undefined) form.append("deactivate_legacy", String(options.deactivate_legacy));
  if (options.deactivate_non_catalog !== undefined) {
    form.append("deactivate_non_catalog", String(options.deactivate_non_catalog));
  }
  if (options.with_platform_prices !== undefined) form.append("with_platform_prices", String(options.with_platform_prices));
  if (options.replace_inventory !== undefined) form.append("replace_inventory", String(options.replace_inventory));
  const res = await api.post(`${ADMIN}/rooms/import/preview/`, form);
  return unwrap<RoomImportPreviewResult>(res) ?? (res.data as any)?.data ?? {};
}

export interface RoomImportCommitResult {
  created?: number;
  updated?: number;
  skipped?: number;
  legacy_deactivated?: number;
  non_catalog_deactivated?: number;
  types_detached?: number;
  orphan_types_removed?: string[];
  types_upserted?: number;
  total_planned?: number;
}

export async function commitAdminRoomsImport(
  import_token: string,
  file?: File | Blob,
  options: {
    skip_existing?: boolean;
    deactivate_legacy?: boolean;
    deactivate_non_catalog?: boolean;
    with_platform_prices?: boolean;
    replace_inventory?: boolean;
  } = {}
): Promise<RoomImportCommitResult> {
  const form = new FormData();
  form.append("import_token", import_token);
  if (file) form.append("file", file as File);
  if (options.skip_existing !== undefined) form.append("skip_existing", String(options.skip_existing));
  if (options.deactivate_legacy !== undefined) form.append("deactivate_legacy", String(options.deactivate_legacy));
  if (options.deactivate_non_catalog !== undefined) {
    form.append("deactivate_non_catalog", String(options.deactivate_non_catalog));
  }
  if (options.with_platform_prices !== undefined) form.append("with_platform_prices", String(options.with_platform_prices));
  if (options.replace_inventory !== undefined) form.append("replace_inventory", String(options.replace_inventory));
  const res = await api.post(`${ADMIN}/rooms/import/commit/`, form);
  return unwrap<RoomImportCommitResult>(res) ?? (res.data as any)?.data ?? {};
}

export async function getAdminRoomTypesPaginated(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  ordering?: string;
  price_min?: number;
  price_max?: number;
}): Promise<PaginatedData<AdminRoomTypeRecord>> {
  const res = await api.get(`${ADMIN}/room-types/`, { params });
  const data = unwrap<PaginatedData<AdminRoomTypeRecord>>(res);
  if (data?.results) return data;
  const raw = (res.data as any)?.data ?? res.data;
  return {
    results: raw?.results ?? [],
    count: raw?.count ?? 0,
    next: raw?.next ?? null,
    previous: raw?.previous ?? null,
  };
}

export async function createAdminRoomType(payload: AdminRoomTypePayload): Promise<AdminRoomTypeRecord> {
  const res = await api.post(`${ADMIN}/room-types/`, payload);
  return unwrap<AdminRoomTypeRecord>(res) ?? (res.data as any)?.data;
}

export async function updateAdminRoomType(id: number, payload: AdminRoomTypePayload): Promise<AdminRoomTypeRecord> {
  const res = await api.put(`${ADMIN}/room-types/${id}/`, payload);
  return unwrap<AdminRoomTypeRecord>(res) ?? (res.data as any)?.data;
}

export async function deleteAdminRoomType(id: number): Promise<void> {
  await api.delete(`${ADMIN}/room-types/${id}/`);
}

export async function applyAdminRoomTypePrice(id: number): Promise<{ updated_count: number }> {
  const res = await api.post(`${ADMIN}/room-types/${id}/apply-price-to-rooms/`, {});
  return unwrap(res) ?? (res.data as any)?.data ?? { updated_count: 0 };
}

export async function getAdminAmenitiesPaginated(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  ordering?: string;
  is_active?: boolean;
}): Promise<PaginatedData<AdminAmenityRecord>> {
  const res = await api.get(`${ADMIN}/amenities/`, { params });
  const data = unwrap<PaginatedData<AdminAmenityRecord>>(res);
  if (data?.results) return data;
  const raw = (res.data as any)?.data ?? res.data;
  return {
    results: raw?.results ?? [],
    count: raw?.count ?? 0,
    next: raw?.next ?? null,
    previous: raw?.previous ?? null,
  };
}

export async function createAdminAmenity(payload: AdminAmenityPayload): Promise<AdminAmenityRecord> {
  const res = await api.post(`${ADMIN}/amenities/`, payload);
  return unwrap<AdminAmenityRecord>(res) ?? (res.data as any)?.data;
}

export async function updateAdminAmenity(id: number, payload: AdminAmenityPayload): Promise<AdminAmenityRecord> {
  const res = await api.put(`${ADMIN}/amenities/${id}/`, payload);
  return unwrap<AdminAmenityRecord>(res) ?? (res.data as any)?.data;
}

export async function deleteAdminAmenity(id: number): Promise<void> {
  await api.delete(`${ADMIN}/amenities/${id}/`);
}

export async function getAdminBuildingsPaginated(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  ordering?: string;
}): Promise<PaginatedData<AdminBuildingRecord>> {
  const res = await api.get(`${ADMIN}/buildings/`, { params });
  const data = unwrap<PaginatedData<AdminBuildingRecord>>(res);
  if (data?.results) return data;
  const raw = (res.data as any)?.data ?? res.data;
  return { results: raw?.results ?? [], count: raw?.count ?? 0, next: raw?.next ?? null, previous: raw?.previous ?? null };
}

export async function createAdminBuilding(payload: Omit<AdminBuildingRecord, "id">): Promise<AdminBuildingRecord> {
  const res = await api.post(`${ADMIN}/buildings/`, payload);
  return unwrap<AdminBuildingRecord>(res) ?? (res.data as any)?.data;
}

export async function updateAdminBuilding(id: number, payload: Partial<AdminBuildingRecord>): Promise<AdminBuildingRecord> {
  const res = await api.put(`${ADMIN}/buildings/${id}/`, payload);
  return unwrap<AdminBuildingRecord>(res) ?? (res.data as any)?.data;
}

export async function deleteAdminBuilding(id: number): Promise<void> {
  await api.delete(`${ADMIN}/buildings/${id}/`);
}

export async function getAdminFloorsPaginated(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  ordering?: string;
  building?: number;
  is_active?: boolean;
}): Promise<PaginatedData<AdminFloorRecord>> {
  const res = await api.get(`${ADMIN}/floors/`, { params });
  const data = unwrap<PaginatedData<AdminFloorRecord>>(res);
  if (data?.results) return data;
  const raw = (res.data as any)?.data ?? res.data;
  return { results: raw?.results ?? [], count: raw?.count ?? 0, next: raw?.next ?? null, previous: raw?.previous ?? null };
}

export async function createAdminFloor(
  payload: Pick<AdminFloorRecord, "building" | "floor_number" | "label"> & Partial<AdminFloorRecord>
): Promise<AdminFloorRecord> {
  const res = await api.post(`${ADMIN}/floors/`, payload);
  return unwrap<AdminFloorRecord>(res) ?? (res.data as any)?.data;
}

export async function updateAdminFloor(id: number, payload: Partial<AdminFloorRecord>): Promise<AdminFloorRecord> {
  const res = await api.put(`${ADMIN}/floors/${id}/`, payload);
  return unwrap<AdminFloorRecord>(res) ?? (res.data as any)?.data;
}

export async function deleteAdminFloor(id: number): Promise<void> {
  await api.delete(`${ADMIN}/floors/${id}/`);
}

export async function bulkUpdateAdminRoomsLegacy(room_ids: string[], action: string): Promise<{ updated_count: number }> {
  return bulkUpdateAdminRooms(room_ids, action);
}

export async function scheduleRoomMaintenance(
  roomId: string,
  payload: { start_datetime: string; end_datetime: string; maintenance_type: string; notes?: string }
): Promise<void> {
  await api.post(`${ADMIN}/rooms/${roomId}/maintenance/`, payload);
}

/** Mirrors `RoomCreateUpdateSerializer` + write-only `status` / `images` (see backend). */
export interface CreateRoomPayload {
  room_number: string;
  /** Staff listing title / short copy (maps to `rooms.room_name`). */
  room_name?: string;
  room_type_id?: number;
  building?: number | null;
  floor_number: number;
  capacity: number;
  max_beds?: number;
  bathrooms?: number;
  /** Square meters (DB column `area_m2`). */
  area_m2: string | number;
  price_per_night: string | number;
  is_available?: boolean;
  room_status_id?: number;
  /** Write-only: slug e.g. available | booked | maintenance */
  status?: string;
  /** Write-only: absolute image URLs; replaces gallery when sent on update. */
  images?: string[];
  /** Write-only: amenity primary keys; replaces `room_amenity` rows when sent on update. */
  amenity_ids?: number[];
}

export async function getRoomTypes(): Promise<{ id: number; code: string; name: string }[]> {
  const res = await api.get("/rooms/types/");
  const data = (res.data as any)?.data ?? (res.data as any)?.results ?? res.data;
  return Array.isArray(data) ? data : [];
}

/** Room types via admin API (uses same auth as other admin calls). Prefer this in admin panel. */
export async function getAdminRoomTypes(): Promise<{ id: number; code: string; name?: string; type?: string }[]> {
  const res = await api.get(`${ADMIN}/rooms/room-types/`);
  const data = (res.data as any)?.data ?? (res.data as any)?.results ?? res.data;
  return Array.isArray(data) ? data : [];
}

export async function getAmenities(): Promise<{ id: number; code: string; name: string }[]> {
  const res = await api.get("/rooms/amenities/");
  const data = (res.data as any)?.data ?? (res.data as any)?.results ?? res.data;
  return Array.isArray(data) ? data : [];
}

/** Map frontend room_type_id to API field room_type for Django REST. Omit room_type when undefined so backend can accept null. */
function toApiRoomPayload(payload: CreateRoomPayload | Partial<CreateRoomPayload>): Record<string, unknown> {
  const { room_type_id, room_status_id, ...rest } = payload as CreateRoomPayload & {
    room_type_id?: number;
    room_status_id?: number;
  };
  const out: Record<string, unknown> = { ...rest };
  if (room_type_id !== undefined && room_type_id !== null) out.room_type = room_type_id;
  if (room_status_id !== undefined && room_status_id !== null) out.room_status = room_status_id;
  return out;
}

export async function createAdminRoom(payload: CreateRoomPayload): Promise<any> {
  const res = await api.post(`${ADMIN}/rooms/`, toApiRoomPayload(payload));
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function updateAdminRoom(id: string, payload: Partial<CreateRoomPayload>): Promise<any> {
  const res = await api.put(`${ADMIN}/rooms/${id}/`, toApiRoomPayload(payload));
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function deleteAdminRoom(id: string): Promise<void> {
  await api.delete(`${ADMIN}/rooms/${id}/`);
}

const IMAGE_ACCEPT = "image/jpeg,image/jpg,image/png,image/gif,image/webp,image/svg+xml";

/** Upload room images (multipart). Returns list of image URLs. */
export async function uploadRoomImages(files: File[]): Promise<string[]> {
  if (!files?.length) return [];
  const form = new FormData();
  files.forEach((file) => form.append("files", file));
  const res = await api.post(`${ADMIN}/rooms/upload-images/`, form);
  const data = unwrap<{ urls?: string[] }>(res) ?? (res.data as any)?.data;
  return Array.isArray(data?.urls) ? data.urls : [];
}

export { IMAGE_ACCEPT };

// --------------- Admin Customers ---------------

export interface AdminCustomersParams {
  page?: number;
  page_size?: number;
  role?: string;
  user_type_id?: number;
  is_verified?: boolean;
  search?: string;
  ordering?: string;
  /** ISO date YYYY-MM-DD — filter by account created (join) date */
  joined_from?: string;
  joined_to?: string;
}

export async function getAdminCustomers(params: AdminCustomersParams = {}): Promise<PaginatedData<any>> {
  const res = await api.get(`${ADMIN}/customers/`, { params: params as Record<string, string | number | boolean | undefined> });
  const data = unwrap<PaginatedData<any>>(res);
  if (data?.results) return data;
  const raw = (res.data as any)?.data ?? res.data;
  return {
    results: raw?.results ?? [],
    count: raw?.count ?? 0,
    next: raw?.next ?? null,
    previous: raw?.previous ?? null,
  };
}

export async function getAdminCustomerById(id: string): Promise<any> {
  const res = await api.get(`${ADMIN}/customers/${id}/`);
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function blockCustomer(id: string): Promise<any> {
  const res = await api.post(`${ADMIN}/customers/${id}/block/`);
  return unwrap<any>(res) ?? res.data;
}

export async function unblockCustomer(id: string): Promise<any> {
  const res = await api.delete(`${ADMIN}/customers/${id}/block/`);
  return unwrap<any>(res) ?? res.data;
}

export async function updateCustomerRole(id: string, role: string): Promise<any> {
  const res = await api.put(`${ADMIN}/customers/${id}/role/`, { role });
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export interface CreateCustomerPayload {
  email: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  password?: string;
}

export async function createAdminCustomer(payload: CreateCustomerPayload): Promise<any> {
  const res = await api.post(`${ADMIN}/customers/`, payload);
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function updateAdminCustomer(id: string, payload: Partial<CreateCustomerPayload>): Promise<any> {
  const res = await api.put(`${ADMIN}/customers/${id}/`, payload);
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function deleteAdminCustomer(id: string): Promise<void> {
  await api.delete(`${ADMIN}/customers/${id}/`);
}

/** GET /api/admin/customers/role-counts/ - counts per role for Roles tab */
export async function getAdminRoleCounts(): Promise<Record<string, number>> {
  const res = await api.get(`${ADMIN}/customers/role-counts/`);
  const data = unwrap<Record<string, number>>(res) ?? (res.data as any)?.data;
  return data ?? {};
}

// --------------- Admin Employees (staff) ---------------

export interface AdminEmployeesParams {
  page?: number;
  page_size?: number;
  search?: string;
  role?: string;
  user_type_id?: number;
  ordering?: string;
  joined_from?: string;
  joined_to?: string;
}

export async function getAdminEmployees(params: AdminEmployeesParams = {}): Promise<PaginatedData<any>> {
  const res = await api.get(`${ADMIN}/employees/`, { params: params as Record<string, string | number | undefined> });
  const data = unwrap<PaginatedData<any>>(res);
  if (data?.results) return data;
  const raw = (res.data as any)?.data ?? res.data;
  return {
    results: raw?.results ?? [],
    count: raw?.count ?? 0,
    next: raw?.next ?? null,
    previous: raw?.previous ?? null,
  };
}

export async function getAdminEmployeeById(id: string): Promise<any> {
  const res = await api.get(`${ADMIN}/employees/${id}/`);
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function blockEmployee(id: string): Promise<any> {
  const res = await api.post(`${ADMIN}/employees/${id}/block/`);
  return unwrap<any>(res) ?? res.data;
}

export async function unblockEmployee(id: string): Promise<any> {
  const res = await api.delete(`${ADMIN}/employees/${id}/block/`);
  return unwrap<any>(res) ?? res.data;
}

export interface CreateEmployeePayload {
  email: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  /** Omit or leave blank to let the server generate a temporary password. */
  password?: string;
  role: string;
}

export async function createAdminEmployee(payload: CreateEmployeePayload): Promise<any> {
  const res = await api.post(`${ADMIN}/employees/`, payload);
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function updateAdminEmployee(id: string, payload: Partial<CreateEmployeePayload>): Promise<any> {
  const res = await api.put(`${ADMIN}/employees/${id}/`, payload);
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function deleteAdminEmployee(id: string): Promise<void> {
  await api.delete(`${ADMIN}/employees/${id}/`);
}

// --------------- Admin Reports ---------------

export async function getRevenueReport(params?: { start_date?: string; end_date?: string; room_type_id?: number }): Promise<any> {
  const res = await api.get(`${ADMIN}/reports/revenue/`, { params });
  return unwrap<any>(res) ?? res.data;
}

export async function getOccupancyReport(params?: { start_date?: string; end_date?: string }): Promise<any> {
  const res = await api.get(`${ADMIN}/reports/occupancy/`, { params });
  return unwrap<any>(res) ?? res.data;
}

export async function getCustomersReport(params?: { start_date?: string; end_date?: string }): Promise<any> {
  const res = await api.get(`${ADMIN}/reports/customers/`, { params });
  return unwrap<any>(res) ?? res.data;
}

/** Client-built CSV when server has no dedicated customer export endpoint. */
export function buildCustomersReportCsv(data: {
  new_customers_count?: number;
  returning_customers_count?: number;
  top_customers?: { user_id?: string; email?: string; booking_count?: number; total_spent?: string }[];
}): string {
  const lines = [
    "metric,value",
    `new_customers,${data.new_customers_count ?? 0}`,
    `returning_customers,${data.returning_customers_count ?? 0}`,
    "",
    "user_id,email,reservation_count,total_spent",
  ];
  for (const row of data.top_customers ?? []) {
    const email = (row.email ?? "").replace(/,/g, " ");
    lines.push(`${row.user_id ?? ""},${email},${row.booking_count ?? 0},${row.total_spent ?? ""}`);
  }
  return lines.join("\n");
}

export async function exportReport(payload: {
  format: "csv" | "excel" | "pdf";
  report_type: "revenue" | "occupancy" | "customers" | "bookings" | "reservations" | "transactions" | string;
  start_date?: string;
  end_date?: string;
  columns?: string[];
}): Promise<Blob | string> {
  const body: Record<string, unknown> = {
    format: payload.format,
    report_type: payload.report_type,
    start_date: payload.start_date,
    end_date: payload.end_date,
  };
  if (payload.columns?.length) {
    body.columns = payload.columns;
  }
  const res = await api.post(`${ADMIN}/reports/export/`, body, {
    responseType: Platform.OS === "web" ? "blob" : "arraybuffer",
  });
  return res.data;
}

// --------------- Admin user types (public.user_type) ---------------

export interface AdminUserType {
  id: number;
  type: string;
  is_system?: boolean;
  permissions?: string[];
  user_count?: number;
}

export async function getAdminUserTypes(params?: { page?: number; page_size?: number }): Promise<PaginatedData<AdminUserType>> {
  const res = await api.get(`${ADMIN}/user-types/`, { params: params as Record<string, number | undefined> });
  const data = unwrap<PaginatedData<AdminUserType>>(res);
  if (data?.results) return data;
  const raw = (res.data as any)?.data ?? res.data;
  return {
    results: raw?.results ?? (Array.isArray(raw) ? raw : []),
    count: raw?.count ?? (Array.isArray(raw) ? raw.length : 0),
    next: raw?.next ?? null,
    previous: raw?.previous ?? null,
  };
}

export async function getAdminUserTypeById(id: string | number): Promise<AdminUserType> {
  const res = await api.get(`${ADMIN}/user-types/${id}/`);
  const data = unwrap<AdminUserType>(res);
  if (data) return data;
  return (res.data as any)?.data ?? res.data;
}

export async function createAdminUserType(payload: { type: string }): Promise<AdminUserType> {
  const res = await api.post(`${ADMIN}/user-types/`, payload);
  return unwrap<AdminUserType>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function updateAdminUserType(id: string | number, payload: { type?: string }): Promise<AdminUserType> {
  const res = await api.patch(`${ADMIN}/user-types/${id}/`, payload);
  return unwrap<AdminUserType>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function deleteAdminUserType(id: string | number): Promise<void> {
  await api.delete(`${ADMIN}/user-types/${id}/`);
}

// --------------- System Health (Monitoring) ---------------

export interface SystemHealthStatus {
  status?: string;
  database: { online: boolean; latency_ms: number | null; last_backup: string | null; storage_used_mb: number | null };
  api: {
    online: boolean;
    response_time_avg_ms: number;
    requests_per_minute: number | null;
    error_rate_percent: number;
    /** Server: not real APM; use client monitoring rows for admin route health. */
    placeholder_metrics?: boolean;
  };
  redis: {
    online: boolean;
    memory_used_mb: number | null;
    connected_clients: number | null;
    /** django-redis vs LocMem when USE_LOCAL_CACHE=1 */
    backend?: string | null;
  };
  celery?: {
    broker_reachable?: boolean;
    workers_online?: number;
    workers_responded_to_inspect?: boolean;
    online?: boolean;
    inspect_available?: boolean;
  };
  door_locks: { total: number; online: number; offline: number; battery_alerts: number };
  email_service: { configured: boolean; last_sent_at: string | null; failed_24h: number };
  payment_gateway: { configured: boolean; last_transaction_at: string | null; failed_24h: number };
  last_check_at: string;
}

export async function getSystemHealth(): Promise<SystemHealthStatus> {
  const res = await api.get(`${ADMIN}/system-health/`, { timeout: SYSTEM_HEALTH_TIMEOUT_MS });
  const data = unwrap<SystemHealthStatus>(res);
  if (data) return data;
  return (res.data as any)?.data ?? res.data;
}

export interface SystemHealthLog {
  id: string;
  timestamp: string;
  severity: string;
  module: string;
  message: string;
  stack_trace?: string | null;
  user_id?: string | null;
  action_taken?: string | null;
}

export async function getSystemHealthLogs(params?: {
  severity?: string;
  module?: string;
  search?: string;
  page?: number;
  page_size?: number;
}): Promise<{ results: SystemHealthLog[]; count: number; page: number; page_size: number; next: boolean; previous: boolean }> {
  const res = await api.get(`${ADMIN}/system-health/logs/`, {
    params: params as Record<string, string | number | undefined>,
    timeout: SYSTEM_HEALTH_TIMEOUT_MS,
  });
  const data = unwrap<any>(res);
  if (data?.results) return data;
  const raw = (res.data as any)?.data ?? res.data;
  return {
    results: raw?.results ?? [],
    count: raw?.count ?? 0,
    page: raw?.page ?? 1,
    page_size: raw?.page_size ?? 20,
    next: !!raw?.next,
    previous: !!raw?.previous,
  };
}

export async function getSystemHealthMetrics(): Promise<{
  response_time_24h: { time: string; value_ms: number }[];
  requests_per_minute_24h: { time: string; value: number }[];
  error_rate_7d: { date: string; value_percent: number }[];
  database_avg_query_ms: number;
  cache_hit_rate_percent: number;
}> {
  const res = await api.get(`${ADMIN}/system-health/metrics/`, { timeout: SYSTEM_HEALTH_TIMEOUT_MS });
  const data = unwrap<any>(res);
  return data ?? (res.data as any)?.data ?? res.data;
}

export interface SystemHealthAlert {
  id: string;
  title: string;
  severity: string;
  timestamp: string;
  acknowledged?: boolean;
  acknowledged_at?: string;
  acknowledged_by?: string;
}

export async function getSystemHealthAlerts(): Promise<{ results: SystemHealthAlert[]; count: number }> {
  const res = await api.get(`${ADMIN}/system-health/alerts/`, { timeout: SYSTEM_HEALTH_TIMEOUT_MS });
  const data = unwrap<any>(res);
  if (data?.results) return data;
  const raw = (res.data as any)?.data ?? res.data;
  return { results: raw?.results ?? [], count: raw?.count ?? 0 };
}

export async function acknowledgeSystemHealthAlert(alertId: string): Promise<any> {
  const res = await api.post(`${ADMIN}/system-health/alerts/acknowledge/`, { alert_id: alertId });
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function resolveSystemHealthAlert(alertId: string): Promise<any> {
  const res = await api.post(`${ADMIN}/system-health/alerts/resolve/`, { alert_id: alertId });
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function exportSystemHealthLogs(severity?: string): Promise<Blob | string> {
  const res = await api.get(`${ADMIN}/system-health/logs/export/`, {
    params: severity ? { severity } : undefined,
    responseType: "blob",
  });
  return res.data;
}

export async function clearSystemHealthLogs(): Promise<void> {
  await api.post(`${ADMIN}/system-health/logs/clear/`);
}

// --------------- Admin Settings ---------------

export async function getAdminSettings(): Promise<any> {
  const res = await api.get(`${ADMIN}/settings/`);
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function updateAdminSettings(payload: {
  cancellation_policy?: object;
  email_templates?: object;
  property_name?: string;
  address?: string;
  contact_info?: string;
  payment_notes?: string;
  security_notes?: string;
}): Promise<any> {
  const res = await api.put(`${ADMIN}/settings/update/`, payload);
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}
