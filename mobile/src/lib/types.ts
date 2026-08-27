/**
 * Shared types used by mobile (inlined so Metro does not resolve outside project root).
 * Field names match backend serializers / public schema where applicable.
 */

export interface UserTypeRef {
  id: number;
  type: string;
}

/**
 * Auth + profile user shape. Login uses compact `user_auth_dict` (user_type slug string);
 * GET /auth/profile/ uses ProfileSerializer (same name fields, user_type slug).
 */
export interface User {
  id: number;
  username?: string;
  email: string;
  firstname?: string;
  middlename?: string | null;
  lastname?: string;
  nationality?: string | null;
  preferred_language?: string;
  mobile?: string | null;
  /** API slug from login/profile (e.g. customer, manager). */
  user_type?: string | UserTypeRef | null;
  creationdate?: string;
  is_verified?: boolean;
  /** Legacy / alternate keys still used in some UI paths */
  first_name?: string;
  last_name?: string;
  name?: string;
  phone?: string;
  role?: string;
  role_display?: string;
  user_type_id?: number | null;
  auth_provider?: string;
  auth_provider_display?: string;
  email_verified?: boolean;
  phone_verified?: boolean;
  is_active?: boolean;
  is_staff?: boolean;
  date_joined?: string;
  created_at?: string;
  updated_at?: string;
}

export interface RoomImage {
  id: number;
  image_url: string;
  image_order: number;
  is_primary: boolean;
}

/** Room from `RoomSerializer` / `RoomListSerializer` (list adds legacy keys). */
export interface Room {
  id: number;
  room_name: string | null;
  room_number: string;
  building?: number | null;
  building_name?: string | null;
  /** Full street / area line from `buildings.address` when included in API */
  building_address?: string | null;
  floor_number?: number | null;
  capacity?: number;
  max_beds?: number | null;
  area_m2?: number | null;
  bathrooms?: number | null;
  room_type?: number | { id: number; type?: string; name?: string; description?: string };
  room_type_name?: string;
  room_status?: number;
  room_status_name?: string;
  websites_price_per_night?: number | string | null;
  /** Legacy read-only alias from `RoomListSerializer` */
  price_per_night?: string | number;
  is_available?: boolean;
  status?: string;
  status_display?: string;
  max_occupancy?: number;
  /** From API when derivable (e.g. balcony on room_platforms). */
  view_type?: string | null;
  amenities?: { id: number; name: string; description?: string }[];
  images?: RoomImage[];
  activation_date?: string | null;
  deactivation_date?: string | null;
  created_at?: string;
  updated_at?: string;
  /** From `RoomListSerializer.display_name` */
  display_name?: string | null;
}

/** `ReservationSerializer` + list nested `room`. */
export interface Reservation {
  id: number;
  user: number | null;
  user_name: string | null;
  room: number;
  room_number: string;
  room_name: string | null;
  platform: number | null;
  platform_name: string | null;
  creation_date: string;
  check_in: string;
  check_out: string;
  notes: string | null;
  total_payment: number;
  actually_paid: number;
  confirmed: boolean;
  confirmation_date: string | null;
  confirmed_by: string | null;
  cancelation_reason?: number | null;
  cancelation_reason_text?: string | null;
  canceled: boolean;
  cancelation_date: string | null;
  canceled_by: string | null;
  cancelation_note: string | null;
  cancelation_policy_rate: number;
  hold: boolean;
  holding_date: string | null;
  held_by: string | null;
  created_at: string;
  updated_at: string;
  guest_email?: string | null;
  guest_phone?: string | null;
  guest_first_name?: string | null;
  guest_last_name?: string | null;
  newsletter_subscribed?: boolean;
  is_guest_booking?: boolean;
  /** Booking.com / OTA import (when set, links to extranet in admin) */
  ota_source?: string | null;
  ota_reservation_id?: string | null;
  ota_extranet_url?: string | null;
  ota_property_name?: string | null;
  ota_room_label?: string | null;
  /** List serializer may expose ids with legacy names */
  user_id?: number | null;
  room_id?: number;
  platform_id?: number | null;
}

/** List endpoint may return `room` as id or nested `Room` object. */
export type ReservationWithRoom = Omit<Reservation, "room"> & { room: number | Room };

/** Full transaction log row from `TransactionLogSerializer`. */
export interface TransactionLog {
  id: number;
  reservation: number;
  reservation_number: string;
  transaction_type: number;
  transaction_type_name: string;
  transaction_source: number | null;
  transaction_source_name: string | null;
  amount: number;
  payment_method: string | null;
  payment_reference: string | null;
  transaction_status: string;
  creation_date: string;
  created_by?: string;
}

export interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
