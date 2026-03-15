/**
 * usePagination: page state, total pages, next/prev/goTo. For list/table views.
 */
import { useState, useCallback, useMemo } from "react";

export interface UsePaginationOptions {
  initialPage?: number;
  pageSize: number;
  totalCount: number;
}

export function usePagination(options: UsePaginationOptions) {
  const { initialPage = 1, pageSize, totalCount } = options;
  const [page, setPage] = useState(initialPage);

  const totalPages = useMemo(
    () => (pageSize > 0 ? Math.max(1, Math.ceil(totalCount / pageSize)) : 1),
    [totalCount, pageSize]
  );

  const hasNext = page < totalPages;
  const hasPrev = page > 1;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalCount);

  const nextPage = useCallback(() => {
    setPage((p) => Math.min(p + 1, totalPages));
  }, [totalPages]);

  const prevPage = useCallback(() => {
    setPage((p) => Math.max(p - 1, 1));
  }, []);

  const goToPage = useCallback(
    (p: number) => {
      setPage(Math.max(1, Math.min(p, totalPages)));
    },
    [totalPages]
  );

  const reset = useCallback(() => setPage(1), []);

  return {
    page,
    pageSize,
    totalCount,
    totalPages,
    hasNext,
    hasPrev,
    from,
    to,
    nextPage,
    prevPage,
    goToPage,
    setPage,
    reset,
  };
}
