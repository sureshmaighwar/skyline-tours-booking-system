/**
 * Auth store factory (inlined for Metro; mirrors shared/store/authStore).
 * Persist merge sets isAuthenticated when token+user exist (partialize omitted that flag before).
 * onRehydrateStorage syncs access token to the same storage the axios client uses (TOKEN_KEY).
 */
import { Platform } from "react-native";

import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import { persist, createJSONStorage, type PersistOptions } from "zustand/middleware";

import { AUTH_STORAGE_KEY, TOKEN_KEY } from "@/constants/authStorageKeys";
import { getRedirectPath, resolveRoleFromUser } from "@/config/dashboard.config";

import type { User , StorageAdapter } from "./types";

export interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  /** Post-login route hint (derived from role; not persisted). */
  redirectPath: string | null;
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
        partialize: (s: AuthState) => ({
          user: s.user,
          token: s.token,
          isAuthenticated: !!(s.user && s.token),
        }),
        merge: (persisted, current) => {
          const p = (persisted as Partial<AuthState> | undefined) ?? {};
          const next = { ...current, ...p } as AuthState;
          next.isAuthenticated = !!(next.token && next.user);
          next.redirectPath =
            next.user && next.token ? getRedirectPath(resolveRoleFromUser(next.user)) : null;
          return next;
        },
        onRehydrateStorage: () => (state) => {
          if (!state?.token) return;
          try {
            if (Platform.OS === "web" && typeof localStorage !== "undefined") {
              localStorage.setItem(TOKEN_KEY, state.token);
            } else {
              void SecureStore.setItemAsync(TOKEN_KEY, state.token);
            }
          } catch (_) {
            /* ignore */
          }
        },
      }
    : { name: AUTH_STORAGE_KEY, skipHydration: true };

  return create<AuthState>()(
    persist(
      (set) => ({
        user: null,
        token: null,
        isAuthenticated: false,
        redirectPath: null,
        loading: false,
        error: null,
        login: (user, token) =>
          set({
            user,
            token,
            isAuthenticated: true,
            error: null,
            redirectPath: getRedirectPath(resolveRoleFromUser(user)),
          }),
        logout: () =>
          set({ user: null, token: null, isAuthenticated: false, error: null, redirectPath: null }),
        setUser: (user) =>
          set((s) => ({
            user,
            redirectPath: user ? getRedirectPath(resolveRoleFromUser(user)) : null,
          })),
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
