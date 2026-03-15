/**
 * Shared TypeScript types for Skyline Tours (API entities and responses).
 */

export interface User {
  id: number;
  uuid: string;
  email: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  role?: string;
  auth_provider?: string;
  is_verified?: boolean;
  email_verified?: boolean;
  phone_verified?: boolean;
  date_of_birth?: string | null;
  created_at?: string;
}

export interface Room {
  id: number;
  uuid: string;
  room_number: string;
  room_type: number | { id: number; name: string };
  price_per_night: string;
  amenities?: unknown[] | { id: number; name: string }[];
  status?: string;
  images?: string[];
  max_occupancy?: number;
  description?: string;
  floor_number?: number;
}

export interface Booking {
  id: number | string;
  uuid: string;
  booking_reference: string;
  room: number | Room;
  user?: number | User | null;
  check_in_date: string;
  check_out_date: string;
  total_price: string;
  payment_status: string;
  booking_status: string;
  guest_count?: number;
  special_requests?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Payment {
  id: number;
  uuid: string;
  booking_id?: number;
  booking?: number | Booking;
  amount: string;
  payment_method: string;
  transaction_id: string;
  status: string;
  created_at?: string;
  updated_at?: string;
}

export interface DoorLock {
  id: number;
  uuid: string;
  room_id?: string;
  room?: { uuid: string };
  status?: string;
  battery_level?: number;
  last_accessed?: string | null;
}

export interface APIResponse<T = unknown> {
  data?: T;
  message?: string;
  success?: boolean;
}

export interface PaginatedResponse<T> {
  results: T[];
  count: number;
  next: string | null;
  previous: string | null;
}
