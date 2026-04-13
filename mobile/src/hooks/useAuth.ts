/**
 * useAuth: auth state, token validity, auto-refresh, logout.
 */
import { useCallback, useEffect, useRef } from "react";

import { logoutSession } from "@/services/auth.service";
import { getProfile , setTokenGetter } from "@/shared";
import { useAuthStore } from "@/store/authStore";
import { clearRoomsFilters } from "@/store/roomsStore";

export function useAuth() {
  const { user, token, isAuthenticated, login, logout: storeLogout, setUser } = useAuthStore();
  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const logout = useCallback(async () => {
    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current);
      refreshTimeoutRef.current = null;
    }
    setTokenGetter(() => null);
    await logoutSession();
    clearRoomsFilters();
    storeLogout();
  }, [storeLogout]);

  useEffect(() => {
    setTokenGetter(() => token ?? null);
  }, [token]);

  useEffect(() => {
    if (!token || !isAuthenticated) return;

    const refreshProfile = async () => {
      try {
        const profile = await getProfile();
        if (profile) setUser(profile);
      } catch {
        logout();
      }
    };

    refreshProfile();
    const interval = setInterval(refreshProfile, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [token, isAuthenticated, setUser, logout]);

  return {
    user,
    token,
    isAuthenticated,
    login,
    logout,
    setUser,
  };
}
