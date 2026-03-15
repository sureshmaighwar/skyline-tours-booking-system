/**
 * Booking store (inlined for Metro; mirrors shared/store/bookingStore).
 */
import { create } from "zustand";
import type { Booking } from "./types";

interface BookingState {
  currentBooking: Booking | null;
  bookings: Booking[];
  setBooking: (booking: Booking | null) => void;
  clearBooking: () => void;
  addBooking: (booking: Booking) => void;
  setBookings: (bookings: Booking[]) => void;
}

export const useBookingStore = create<BookingState>((set) => ({
  currentBooking: null,
  bookings: [],
  setBooking: (currentBooking) => set({ currentBooking }),
  clearBooking: () => set({ currentBooking: null }),
  addBooking: (booking) =>
    set((s) => ({ bookings: [booking, ...s.bookings] })),
  setBookings: (bookings) => set({ bookings }),
}));
