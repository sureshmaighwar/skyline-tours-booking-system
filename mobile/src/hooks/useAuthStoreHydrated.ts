import { useEffect, useState } from "react";

import { useAuthStore } from "@/store/authStore";

/**
 * True after Zustand persist has finished loading from storage.
 * Use before admin API queries so requests do not run with token only in the persist blob
 * while TOKEN_KEY / in-memory state are still empty (avoids 401 + refresh storms on web).
 */
export function useAuthStoreHydrated(): boolean {
  const persistApi = useAuthStore.persist;
  const [hydrated, setHydrated] = useState(() => {
    if (!persistApi || typeof persistApi.hasHydrated !== "function") return true;
    return persistApi.hasHydrated();
  });

  useEffect(() => {
    if (!persistApi || typeof persistApi.hasHydrated !== "function") {
      setHydrated(true);
      return;
    }
    if (persistApi.hasHydrated()) {
      setHydrated(true);
      return;
    }
    const unsub = persistApi.onFinishHydration(() => setHydrated(true));
    const safety = setTimeout(() => setHydrated(true), 4000);
    return () => {
      if (typeof unsub === "function") unsub();
      clearTimeout(safety);
    };
  }, [persistApi]);

  return hydrated;
}
