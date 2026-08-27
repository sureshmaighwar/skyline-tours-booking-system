import { useState, useCallback, useRef, useEffect } from "react";

import {
  defaultReservationListFilters,
  type ReservationListFilterState,
} from "@/types/adminReservations";

export function useReservationFilters() {
  const [filters, setFilters] = useState<ReservationListFilterState>(() => defaultReservationListFilters());
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const patchFilters = useCallback((patch: Partial<ReservationListFilterState>) => {
    setFilters((f) => ({ ...f, ...patch }));
  }, []);

  const clearAllFilters = useCallback(() => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }
    setFilters(defaultReservationListFilters());
  }, []);

  const debouncedSetSearch = useCallback((q: string, onApply: () => void) => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setFilters((f) => ({ ...f, search: q }));
      onApply();
    }, 300);
  }, []);

  useEffect(
    () => () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    },
    []
  );

  return { filters, setFilters, patchFilters, clearAllFilters, searchDebounceRef, debouncedSetSearch };
}
