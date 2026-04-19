import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import { getAdminReservations, type AdminReservation, type AdminReservationsParams, type PaginatedData } from "@/services/admin.service";

/**
 * Server-paginated admin reservations list (react-query).
 */
export function useReservations(
  params: AdminReservationsParams,
  options?: { refetchIntervalMs?: number; enabled?: boolean }
): UseQueryResult<PaginatedData<AdminReservation>> {
  const refetchInterval = options?.refetchIntervalMs ?? 60_000;
  return useQuery({
    queryKey: ["admin", "reservations", params],
    queryFn: () => getAdminReservations(params),
    retry: 1,
    refetchInterval,
    enabled: options?.enabled !== false,
  });
}
