import api from "./api";
import type { Booking } from "../types";

export interface CreateBookingData {
  room: number;
  check_in_date: string;
  check_out_date: string;
  guest_count?: number;
  special_requests?: string;
}

export interface CreateHoldData {
  room: number;
}

export function createBooking(bookingData: CreateBookingData) {
  return api.post<Booking>("/bookings/", bookingData);
}

export function getBookings(filters?: { booking_status?: string }) {
  return api.get<{ results: Booking[] }>("/bookings/", { params: filters });
}

export function getBookingById(id: string) {
  return api.get<Booking>(`/bookings/${id}/`);
}

export function cancelBooking(id: string) {
  return api.post<Booking>(`/bookings/${id}/cancel/`);
}

export function createHold(roomId: number) {
  return api.post("/bookings/holds/", { room: roomId });
}

export function releaseHold(holdId: number) {
  return api.delete(`/bookings/holds/${holdId}/`);
}
