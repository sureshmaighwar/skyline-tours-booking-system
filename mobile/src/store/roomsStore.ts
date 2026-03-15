/**
 * Rooms listing state: filters, sort, view mode, search.
 * Filters are persisted; clear on logout via clearRoomsFilters().
 */
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

const ROOMS_STORAGE_KEY = "stayline-rooms-filters";
const PAGE_SIZE = 10;

export type RoomTypeKey = "apartment" | "suite" | "room" | "studio";
export type SortOption = "price" | "price_desc" | "name" | "newest" | "popular" | "rating";
export type ViewMode = "grid" | "list";

export interface RoomsFiltersState {
  roomTypes: RoomTypeKey[];
  priceMin: number | null;
  priceMax: number | null;
  bedroomCounts: number[];
  bathroomCounts: number[];
  amenityIds: string[];
  checkIn: string | null;
  checkOut: string | null;
  adults: number;
  children: number;
  searchQuery: string;
  sortBy: SortOption;
  viewMode: ViewMode;
}

export interface RoomsFiltersActions {
  setRoomTypes: (types: RoomTypeKey[]) => void;
  toggleRoomType: (type: RoomTypeKey) => void;
  setPriceRange: (min: number | null, max: number | null) => void;
  toggleBedroom: (count: number) => void;
  toggleBathroom: (count: number) => void;
  setAmenityIds: (ids: string[]) => void;
  toggleAmenity: (id: string) => void;
  setCheckIn: (date: string | null) => void;
  setCheckOut: (date: string | null) => void;
  setAdults: (n: number) => void;
  setChildren: (n: number) => void;
  setSearchQuery: (q: string) => void;
  setSortBy: (sort: SortOption) => void;
  setViewMode: (mode: ViewMode) => void;
  clearFilters: () => void;
}

const initialFilters: RoomsFiltersState = {
  roomTypes: [],
  priceMin: null,
  priceMax: null,
  bedroomCounts: [],
  bathroomCounts: [],
  amenityIds: [],
  checkIn: null,
  checkOut: null,
  adults: 1,
  children: 0,
  searchQuery: "",
  sortBy: "price",
  viewMode: "grid",
};

const persistedKeys: (keyof RoomsFiltersState)[] = [
  "roomTypes",
  "priceMin",
  "priceMax",
  "bedroomCounts",
  "bathroomCounts",
  "amenityIds",
  "checkIn",
  "checkOut",
  "adults",
  "children",
];

function partialize(state: RoomsFiltersState) {
  return persistedKeys.reduce((acc, k) => {
    acc[k] = state[k];
    return acc;
  }, {} as Partial<RoomsFiltersState>);
}

export const useRoomsFiltersStore = create<RoomsFiltersState & RoomsFiltersActions>()(
  persist(
    (set) => ({
      ...initialFilters,
      setRoomTypes: (roomTypes) => set({ roomTypes }),
      toggleRoomType: (type) =>
        set((s) => ({
          roomTypes: s.roomTypes.includes(type)
            ? s.roomTypes.filter((t) => t !== type)
            : [...s.roomTypes, type],
        })),
      setPriceRange: (priceMin, priceMax) => set({ priceMin, priceMax }),
      toggleBedroom: (count) =>
        set((s) => ({
          bedroomCounts: s.bedroomCounts.includes(count)
            ? s.bedroomCounts.filter((c) => c !== count)
            : [...s.bedroomCounts, count],
        })),
      toggleBathroom: (count) =>
        set((s) => ({
          bathroomCounts: s.bathroomCounts.includes(count)
            ? s.bathroomCounts.filter((c) => c !== count)
            : [...s.bathroomCounts, count],
        })),
      setAmenityIds: (amenityIds) => set({ amenityIds }),
      toggleAmenity: (id) =>
        set((s) => ({
          amenityIds: s.amenityIds.includes(id)
            ? s.amenityIds.filter((x) => x !== id)
            : [...s.amenityIds, id],
        })),
      setCheckIn: (checkIn) => set({ checkIn }),
      setCheckOut: (checkOut) => set({ checkOut }),
      setAdults: (adults) => set({ adults: Math.max(0, adults) }),
      setChildren: (children) => set({ children: Math.max(0, children) }),
      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setSortBy: (sortBy) => set({ sortBy }),
      setViewMode: (viewMode) => set({ viewMode }),
      clearFilters: () =>
        set({
          roomTypes: [],
          priceMin: null,
          priceMax: null,
          bedroomCounts: [],
          bathroomCounts: [],
          amenityIds: [],
          checkIn: null,
          checkOut: null,
          adults: 1,
          children: 0,
        }),
    }),
    {
      name: ROOMS_STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize,
    }
  )
);

export function clearRoomsFilters() {
  useRoomsFiltersStore.getState().clearFilters();
}

export const ROOMS_PAGE_SIZE = PAGE_SIZE;
