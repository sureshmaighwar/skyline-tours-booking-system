/**
 * Admin dashboard API - stats, bookings, rooms, customers, reports, settings.
 * All under /api/admin/. Responses are { success, data }; we unwrap to data.
 */
import { api } from "./api";

const ADMIN = "/admin";

function unwrap<T>(res: { data?: { success?: boolean; data?: T } }): T | undefined {
  const body = res.data as any;
  if (!body) return undefined;
  if (body.success !== undefined && body.data !== undefined) return body.data as T;
  return body as T;
}

export interface DashboardStats {
  total_rooms: number;
  todays_bookings: number;
  occupancy_rate: number;
  revenue: string;
}

export interface BookingTrendPoint {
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
  new_bookings: number;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const res = await api.get(`${ADMIN}/stats/`);
  const data = unwrap<DashboardStats>(res);
  if (data) return data;
  return {
    total_rooms: 0,
    todays_bookings: 0,
    occupancy_rate: 0,
    revenue: "0",
  };
}

export async function getBookingsTrend(): Promise<{ trend: BookingTrendPoint[] }> {
  const res = await api.get(`${ADMIN}/stats/bookings-trend/`);
  const data = unwrap<{ trend: BookingTrendPoint[] }>(res);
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
  return data ?? { check_ins: 0, check_outs: 0, new_bookings: 0 };
}

// --------------- Admin Bookings ---------------

export interface AdminBookingsParams {
  page?: number;
  page_size?: number;
  booking_status?: string;
  payment_status?: string;
  room_id?: string;
  check_in_from?: string;
  check_in_to?: string;
  search?: string;
  ordering?: string;
}

export interface PaginatedData<T> {
  results: T[];
  count: number;
  next: string | null;
  previous: string | null;
}

export async function getAdminBookings(params: AdminBookingsParams = {}): Promise<PaginatedData<any>> {
  const res = await api.get(`${ADMIN}/bookings/`, { params: params as Record<string, string | number | undefined> });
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

export async function getAdminBookingById(id: string): Promise<any> {
  const res = await api.get(`${ADMIN}/bookings/${id}/`);
  const data = unwrap<any>(res);
  if (data) return data;
  return (res.data as any)?.data ?? res.data;
}

export async function updateAdminBookingStatus(id: string, booking_status: string): Promise<any> {
  const res = await api.put(`${ADMIN}/bookings/${id}/status/`, { booking_status });
  return unwrap<any>(res) ?? (res.data as any)?.data ?? res.data;
}

export async function refundAdminBooking(id: string): Promise<any> {
  const res = await api.post(`${ADMIN}/bookings/${id}/refund/`);
  return unwrap<any>(res) ?? res.data;
}

export async function exportAdminBookings(format: "csv" | "excel" = "csv", params?: Record<string, string>): Promise<Blob | string> {
  const res = await api.get(`${ADMIN}/bookings/export/`, {
    params: { format, ...params },
    responseType: "blob",
  });
  return res.data;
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
}

export async function getAdminRooms(params: AdminRoomsParams = {}): Promise<PaginatedData<any>> {
  const res = await api.get(`${ADMIN}/rooms/`, { params: params as Record<string, string | number | undefined> });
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

export async function bulkUpdateAdminRooms(room_ids: string[], action: string): Promise<{ updated_count: number }> {
  const res = await api.post(`${ADMIN}/rooms/bulk-update/`, { room_ids, action });
  const data = unwrap<{ updated_count: number }>(res);
  return data ?? { updated_count: 0 };
}

export async function scheduleRoomMaintenance(
  roomId: string,
  payload: { start_datetime: string; end_datetime: string; maintenance_type: string; notes?: string }
): Promise<void> {
  await api.post(`${ADMIN}/rooms/${roomId}/maintenance/`, payload);
}

export interface CreateRoomPayload {
  room_number: string;
  room_type_id?: number;
  floor_number?: number;
  price_per_night: string | number;
  description?: string;
  status?: string;
  bed_type?: string;
  room_size_sqft?: number | null;
  bed_size?: string;
  max_occupancy?: number;
  number_of_beds?: number;
  number_of_washrooms?: number;
  images?: string[];
  amenities?: number[];
}

export async function getRoomTypes(): Promise<{ id: number; code: string; name: string }[]> {
  const res = await api.get("/rooms/types/");
  const data = (res.data as any)?.data ?? (res.data as any)?.results ?? res.data;
  return Array.isArray(data) ? data : [];
}

/** Room types via admin API (uses same auth as other admin calls). Prefer this in admin panel. */
export async function getAdminRoomTypes(): Promise<{ id: number; code: string; name: string }[]> {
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
  const { room_type_id, ...rest } = payload as CreateRoomPayload & { room_type_id?: number };
  const out: Record<string, unknown> = { ...rest };
  if (room_type_id !== undefined && room_type_id !== null) out.room_type = room_type_id;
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
  is_verified?: boolean;
  search?: string;
  ordering?: string;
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
}

export async function getAdminEmployees(params: AdminEmployeesParams = {}): Promise<PaginatedData<any>> {
  try {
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
  } catch {
    return { results: [], count: 0, next: null, previous: null };
  }
}

export interface CreateEmployeePayload {
  email: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  password: string;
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

export async function getCustomersReport(): Promise<any> {
  const res = await api.get(`${ADMIN}/reports/customers/`);
  return unwrap<any>(res) ?? res.data;
}

export async function exportReport(payload: {
  format: "csv" | "excel" | "pdf";
  report_type: string;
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
  const res = await api.post(`${ADMIN}/reports/export/`, body, { responseType: "blob" });
  return res.data;
}

// --------------- System Health (Monitoring) ---------------

export interface SystemHealthStatus {
  database: { online: boolean; latency_ms: number | null; last_backup: string | null; storage_used_mb: number | null };
  api: { online: boolean; response_time_avg_ms: number; requests_per_minute: number | null; error_rate_percent: number };
  redis: { online: boolean; memory_used_mb: number | null; connected_clients: number | null };
  door_locks: { total: number; online: number; offline: number; battery_alerts: number };
  email_service: { configured: boolean; last_sent_at: string | null; failed_24h: number };
  payment_gateway: { configured: boolean; last_transaction_at: string | null; failed_24h: number };
  last_check_at: string;
}

export async function getSystemHealth(): Promise<SystemHealthStatus> {
  const res = await api.get(`${ADMIN}/system-health/`);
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
  const res = await api.get(`${ADMIN}/system-health/logs/`, { params: params as Record<string, string | number | undefined> });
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
  const res = await api.get(`${ADMIN}/system-health/metrics/`);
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
  const res = await api.get(`${ADMIN}/system-health/alerts/`);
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
