/**
 * Reservation UI store (inlined for Metro).
 */
import { create } from "zustand";

import type { ReservationWithRoom } from "./types";

interface ReservationState {
  currentReservation: ReservationWithRoom | null;
  reservations: ReservationWithRoom[];
  setReservation: (reservation: ReservationWithRoom | null) => void;
  clearReservation: () => void;
  addReservation: (reservation: ReservationWithRoom) => void;
  setReservations: (reservations: ReservationWithRoom[]) => void;
}

export const useReservationStore = create<ReservationState>((set) => ({
  currentReservation: null,
  reservations: [],
  setReservation: (currentReservation) => set({ currentReservation }),
  clearReservation: () => set({ currentReservation: null }),
  addReservation: (reservation) =>
    set((s) => ({ reservations: [reservation, ...s.reservations] })),
  setReservations: (reservations) => set({ reservations }),
}));
