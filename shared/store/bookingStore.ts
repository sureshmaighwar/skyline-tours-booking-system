import { create } from "zustand";
import type { Booking } from "../types";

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
  setBooking: (currentBooking: Booking | null) => set({ currentBooking }),
  clearBooking: () => set({ currentBooking: null }),
  addBooking: (booking: Booking) =>
    set((s) => ({ bookings: [booking, ...s.bookings] })),
  setBookings: (bookings: Booking[]) => set({ bookings }),
}));
