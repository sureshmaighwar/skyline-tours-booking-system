/**
 * Wishlist store: room IDs persisted to AsyncStorage. Sync key stayline_wishlist.
 */
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

const WISHLIST_KEY = "stayline_wishlist";

interface WishlistState {
  roomIds: number[];
  add: (roomId: number) => void;
  remove: (roomId: number) => void;
  toggle: (roomId: number) => boolean;
  has: (roomId: number) => boolean;
  clear: () => void;
}

export const useWishlistStore = create<WishlistState>()(
  persist(
    (set, get) => ({
      roomIds: [],
      add: (roomId) =>
        set((s) =>
          s.roomIds.includes(roomId) ? s : { roomIds: [...s.roomIds, roomId] }
        ),
      remove: (roomId) =>
        set((s) => ({ roomIds: s.roomIds.filter((id) => id !== roomId) })),
      toggle: (roomId) => {
        const has = get().roomIds.includes(roomId);
        if (has) get().remove(roomId);
        else get().add(roomId);
        return !has;
      },
      has: (roomId) => get().roomIds.includes(roomId),
      clear: () => set({ roomIds: [] }),
    }),
    {
      name: WISHLIST_KEY,
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
