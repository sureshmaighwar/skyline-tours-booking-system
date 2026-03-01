import api from "./api";
import type { Room } from "../types";

export interface RoomFilters {
  room_type?: number;
  check_in_date?: string;
  check_out_date?: string;
  status?: string;
  min_price?: number;
  max_price?: number;
  search?: string;
}

export function getRooms(filters?: RoomFilters) {
  return api.get<{ results: Room[] }>("/rooms/", { params: filters });
}

export function getRoomById(id: string) {
  return api.get<Room>(`/rooms/${id}/`);
}

export function checkAvailability(roomId: string, checkIn: string, checkOut: string) {
  return api.get("/rooms/availability-check/", {
    params: { room: roomId, check_in_date: checkIn, check_out_date: checkOut },
  });
}

export function getRoomTypes() {
  return api.get("/rooms/types/");
}

export function getAmenities() {
  return api.get("/rooms/amenities/");
}
