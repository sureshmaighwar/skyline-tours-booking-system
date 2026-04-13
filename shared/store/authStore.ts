import { create } from "zustand";
import { persist, createJSONStorage, type PersistOptions } from "zustand/middleware";
import type { User } from "../types";
import type { StorageAdapter } from "./storage";

const AUTH_STORAGE_KEY = "skyline-auth";

export interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (user: User, token: string) => void;
  logout: () => void;
  setUser: (user: User | null) => void;
  updateProfile: (data: Partial<User>) => void;
  setToken: (token: string | null) => void;
}

export function createAuthStore(storage?: StorageAdapter) {
  const persistOpts: PersistOptions<AuthState, Partial<AuthState>> = storage
    ? {
        name: AUTH_STORAGE_KEY,
        storage: createJSONStorage<Partial<AuthState>>(() => ({
          getItem: async (k) => storage.getItem(k),
          setItem: async (k, v) => storage.setItem(k, v),
          removeItem: async (k) => storage.removeItem(k),
        })),
        partialize: (s: AuthState) => ({
          user: s.user,
          token: s.token,
          isAuthenticated: !!(s.user && s.token),
        }),
        merge: (persisted, current) => {
          const p = (persisted as Partial<AuthState> | undefined) ?? {};
          const next = { ...current, ...p } as AuthState;
          next.isAuthenticated = !!(next.token && next.user);
          return next;
        },
      }
    : { name: AUTH_STORAGE_KEY, skipHydration: true };

  return create<AuthState>()(
    persist(
      (set) => ({
        user: null,
        token: null,
        isAuthenticated: false,
        login: (user, token) => set({ user, token, isAuthenticated: true }),
        logout: () => set({ user: null, token: null, isAuthenticated: false }),
        setUser: (user) => set({ user }),
        updateProfile: (data) =>
          set((s) => (s.user ? { user: { ...s.user, ...data } } : s)),
        setToken: (token) => set({ token }),
      }),
      persistOpts
    )
  );
}

export const useAuthStore = createAuthStore();
