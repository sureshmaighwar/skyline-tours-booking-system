/**
 * Shared types used by mobile (inlined so Metro does not resolve outside project root).
 */
export interface User {
  id: number;
  uuid: string;
  email: string;
  name?: string;
  phone?: string;
  role?: string;
  auth_provider?: string;
  is_verified?: boolean;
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
  size_sqft?: number;
  description?: string;
  floor_number?: number;
}

export interface Booking {
  id: number;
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

export interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
