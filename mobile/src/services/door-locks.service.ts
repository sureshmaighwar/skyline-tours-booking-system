/**
 * Admin door locks API — /api/admin/door-locks/
 * Responses: { success, data }; unwrap to data.
 */
import { api } from "./api";

const BASE = "/admin/door-locks";

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

function unwrap<T>(res: { data?: { success?: boolean; data?: T } }): T | undefined {
  const body = res.data as Record<string, unknown> | undefined;
  if (!body) return undefined;
  if (body.success !== undefined && body.data !== undefined) return body.data as T;
  return body as T;
}

export type DoorLockConnectionStatus = "online" | "offline" | "error";

/** Aligns with `AdminDoorLockListSerializer` (derived `status`: online | offline | error). */
export interface AdminDoorLock {
  id: number;
  room_id: number | null;
  room_number: string | null;
  lock_serial_number: string;
  status: DoorLockConnectionStatus;
  battery_level: number | null;
  last_accessed: string | null;
  firmware_version: string;
  /** Last 4 chars visible; from CardLock MDB / ingest */
  card_id_masked?: string;
  card_holder?: string;
  mdb_card_status?: string;
  /** CardLock RoomInfo Status (e.g. Vacancy / Guest) */
  room_status_mdb?: string;
  /** From RoomInfo (MDB / ingest) */
  mdb_card_count?: number | null;
  /** Room type label from CardLock (e.g. Standard) */
  mdb_room_type?: string;
}

export interface AdminDoorLockRoom {
  id: number;
  number: string;
  type: string;
}

export interface AdminDoorLockDetail extends AdminDoorLock {
  room: AdminDoorLockRoom | null;
  card_id: string;
  access_code: string;
}

export interface AdminAccessLogUser {
  id: number;
  name: string;
  email: string;
}

export interface AdminReservationLink {
  id: number;
  reference: string;
}

export interface AdminAccessLog {
  id: number;
  access_time: string;
  access_method: string;
  success: boolean;
  user: AdminAccessLogUser | null;
  /** Linked reservation when API provides it (legacy JSON key `booking` is normalized here). */
  reservation: AdminReservationLink | null;
  error_message: string;
}

function normalizeAdminAccessLog(raw: unknown): AdminAccessLog {
  const r = raw as Record<string, unknown>;
  const linkRaw = (r.reservation ?? r.booking) as AdminReservationLink | null | undefined;
  const link =
    linkRaw &&
    typeof linkRaw === "object" &&
    linkRaw.id != null &&
    linkRaw.reference != null
      ? { id: Number(linkRaw.id), reference: String(linkRaw.reference) }
      : null;
  return {
    id: Number(r.id),
    access_time: String(r.access_time ?? ""),
    access_method: String(r.access_method ?? ""),
    success: Boolean(r.success),
    user: (r.user as AdminAccessLogUser | null) ?? null,
    reservation: link,
    error_message: String(r.error_message ?? ""),
  };
}

/** `DoorLockSerializer` — GET /api/locks/ */
export interface PublicDoorLock {
  id: number;
  room_id: number;
  lock_serial_number: string;
  card_id: string;
  access_code: string;
  last_accessed: string | null;
  status: string;
  battery_level: number | null;
  firmware_version: string;
}

/** `AccessLogSerializer` — nested under lock access_logs action. */
export interface PublicAccessLog {
  id: number;
  lock_id: number;
  user_id: number | null;
  access_time: string;
  access_method: string;
  success: boolean;
  error_message: string;
}

export interface DoorLockStats {
  total_locks: number;
  online: number;
  offline: number;
  low_battery: number;
  access_today: number;
  failed_attempts_today: number;
  sync_events_today: number;
}

export interface CardLockSyncEvent {
  id: number;
  created_at: string;
  hotel_id: string;
  device_id: string;
  source: string;
  source_table: string;
  source_key: string;
  event_type: string;
  event_time: string | null;
  data: Record<string, unknown>;
  remote_ip: string;
}

export async function getAdminDoorLockStats(): Promise<DoorLockStats> {
  const res = await api.get(`${BASE}/stats/`);
  const data = unwrap<DoorLockStats>(res);
  return (
    data ?? {
      total_locks: 0,
      online: 0,
      offline: 0,
      low_battery: 0,
      access_today: 0,
      failed_attempts_today: 0,
      sync_events_today: 0,
    }
  );
}

export async function getAdminCardLockSyncEvents(params?: {
  page?: number;
  page_size?: number;
}): Promise<Paginated<CardLockSyncEvent>> {
  const res = await api.get("/admin/cardlock-sync-events/", { params: params as Record<string, string | number | undefined> });
  const data = unwrap<Paginated<CardLockSyncEvent>>(res);
  if (data?.results) return data;
  const raw = (res.data as { data?: Paginated<CardLockSyncEvent> })?.data ?? (res.data as Paginated<CardLockSyncEvent>);
  return {
    results: raw?.results ?? [],
    count: raw?.count ?? 0,
    next: raw?.next ?? null,
    previous: raw?.previous ?? null,
  };
}

export async function getAdminDoorLocks(params?: {
  search?: string;
  connection_status?: string;
  page?: number;
  page_size?: number;
}): Promise<Paginated<AdminDoorLock>> {
  const res = await api.get(BASE + "/", { params: params as Record<string, string | number | undefined> });
  const data = unwrap<Paginated<AdminDoorLock>>(res);
  if (data?.results) return data;
  const raw = (res.data as { data?: Paginated<AdminDoorLock> })?.data ?? (res.data as Paginated<AdminDoorLock>);
  return {
    results: raw?.results ?? [],
    count: raw?.count ?? 0,
    next: raw?.next ?? null,
    previous: raw?.previous ?? null,
  };
}

export async function getAdminDoorLockById(id: number): Promise<AdminDoorLockDetail> {
  const res = await api.get(`${BASE}/${id}/`);
  const data = unwrap<AdminDoorLockDetail>(res);
  if (data) return data;
  return (res.data as { data?: AdminDoorLockDetail }).data as AdminDoorLockDetail;
}

export async function getAdminDoorLockAccessLogs(
  id: number,
  page = 1,
  pageSize = 20
): Promise<Paginated<AdminAccessLog>> {
  const res = await api.get(`${BASE}/${id}/access-logs/`, {
    params: { page, page_size: pageSize },
  });
  const data = unwrap<Paginated<AdminAccessLog>>(res);
  const raw =
    data ??
    (res.data as { data?: Paginated<AdminAccessLog> })?.data ??
    (res.data as Paginated<AdminAccessLog>);
  return {
    results: (raw?.results ?? []).map((row) => normalizeAdminAccessLog(row)),
    count: raw?.count ?? 0,
    next: raw?.next ?? null,
    previous: raw?.previous ?? null,
  };
}

export async function adminDoorLockUnlock(
  id: number,
  reason?: string
): Promise<{ success: boolean; message?: string; data?: { status?: string } }> {
  const res = await api.post(`${BASE}/${id}/unlock/`, { reason: reason ?? "" });
  const body = res.data as { success?: boolean; message?: string; data?: { status?: string } };
  return { success: body.success !== false, message: body.message, data: body.data };
}

export async function adminDoorLockLock(
  id: number
): Promise<{ success: boolean; message?: string; data?: { status?: string } }> {
  const res = await api.post(`${BASE}/${id}/lock/`, {});
  const body = res.data as { success?: boolean; message?: string; data?: { status?: string } };
  return { success: body.success !== false, message: body.message, data: body.data };
}

export async function adminDoorLockGenerateCode(
  id: number,
  durationMinutes = 60
): Promise<{ success: boolean; message?: string; data?: { code?: string; duration_minutes?: number } }> {
  const res = await api.post(`${BASE}/${id}/generate-code/`, { duration_minutes: durationMinutes });
  const body = res.data as {
    success?: boolean;
    message?: string;
    data?: { code?: string; duration_minutes?: number };
  };
  return { success: body.success !== false, message: body.message, data: body.data };
}
