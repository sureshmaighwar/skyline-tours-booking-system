/**
 * useAuth: auth state, token validity, auto-refresh, logout.
 */
import { useCallback, useEffect, useRef } from "react";
import { useAuthStore } from "@/store/authStore";
import { clearRoomsFilters } from "@/store/roomsStore";
import { getProfile } from "@/shared";
import { setTokenGetter } from "@/shared";
import { clearTokens } from "@/services/auth.service";

export function useAuth() {
  const { user, token, isAuthenticated, login, logout: storeLogout, setUser } = useAuthStore();
  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const logout = useCallback(async () => {
    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current);
      refreshTimeoutRef.current = null;
    }
    setTokenGetter(() => null);
    await clearTokens();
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
        const res = await getProfile();
        const data = res.data;
        if (data) setUser(data);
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
