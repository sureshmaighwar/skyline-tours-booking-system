/**
 * Auth store factory (inlined for Metro; mirrors shared/store/authStore).
 */
import { create } from "zustand";
import { persist, createJSONStorage, type PersistOptions } from "zustand/middleware";
import type { User } from "./types";
import type { StorageAdapter } from "./types";

const AUTH_STORAGE_KEY = "skyline-auth";

export interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
  login: (user: User, token: string) => void;
  logout: () => void;
  setUser: (user: User | null) => void;
  updateProfile: (data: Partial<User>) => void;
  setToken: (token: string | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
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
        partialize: (s: AuthState) => ({ user: s.user, token: s.token }),
      }
    : { name: AUTH_STORAGE_KEY, skipHydration: true };

  return create<AuthState>()(
    persist(
      (set) => ({
        user: null,
        token: null,
        isAuthenticated: false,
        loading: false,
        error: null,
        login: (user, token) => set({ user, token, isAuthenticated: true, error: null }),
        logout: () => set({ user: null, token: null, isAuthenticated: false, error: null }),
        setUser: (user) => set({ user }),
        updateProfile: (data) =>
          set((s) => (s.user ? { user: { ...s.user, ...data } } : s)),
        setToken: (token) => set({ token }),
        setLoading: (loading) => set({ loading }),
        setError: (error) => set({ error }),
      }),
      persistOpts
    )
  );
}
