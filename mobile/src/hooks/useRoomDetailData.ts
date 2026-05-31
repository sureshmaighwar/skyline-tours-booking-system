import { useMemo, useCallback } from "react";

import axios from "axios";
import { addDays, startOfDay } from "date-fns";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";

import {
  getRoomById,
  getRoomAvailability,
  getRoomReviews,
  getRooms,
  roomImageUrlList,
  type AvailabilityDay,
  type RoomDetail,
} from "@/services/rooms.service";
import { toYmdLocal } from "@/utils/dateYmd";
import { isValidRoomLookupId } from "@/utils/roomId";

const CALENDAR_HORIZON_DAYS = 90;

export function useRoomDetailData(roomId: string) {
  const roomIdOk = isValidRoomLookupId(roomId);

  const calendarRange = useMemo(() => {
    const start = startOfDay(new Date());
    return {
      checkInStr: toYmdLocal(start),
      checkOutStr: toYmdLocal(addDays(start, CALENDAR_HORIZON_DAYS)),
    };
  }, []);

  const roomQuery = useQuery<RoomDetail>({
    queryKey: ["room", "detail", roomId],
    queryFn: () => getRoomById(roomId),
    enabled: !!roomId && roomIdOk,
  });

  const room = roomQuery.data;
  const hasEmbeddedCalendar =
    Array.isArray(room?.availability_calendar) && room.availability_calendar.length > 0;

  const availabilityQuery = useQuery({
    queryKey: [
      "room",
      roomId,
      "availability",
      "calendar",
      calendarRange.checkInStr,
      calendarRange.checkOutStr,
    ],
    queryFn: async (): Promise<{ rows: AvailabilityDay[]; endpointMissing: boolean }> => {
      try {
        const rows = await getRoomAvailability(roomId, {
          check_in: calendarRange.checkInStr,
          check_out: calendarRange.checkOutStr,
        });
        return { rows, endpointMissing: false };
      } catch (e) {
        if (axios.isAxiosError(e) && e.response?.status === 404) {
          return { rows: [], endpointMissing: true };
        }
        throw e;
      }
    },
    enabled: !!roomId && roomIdOk && !!room && !hasEmbeddedCalendar,
  });

  const reviewsQuery = useInfiniteQuery({
    queryKey: ["room", roomId, "reviews"],
    queryFn: ({ pageParam }) => getRoomReviews(roomId, pageParam as number),
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((acc, p) => acc + (p.results?.length ?? 0), 0);
      return loaded < (lastPage.count ?? 0) ? allPages.length + 1 : undefined;
    },
    initialPageParam: 1,
    enabled: !!roomId && roomIdOk,
  });

  const relatedQuery = useQuery({
    queryKey: ["room", roomId, "related"],
    queryFn: () => getRooms({ page_size: 6 }, { skipAuth: true }),
    enabled: !!roomId && roomIdOk,
  });

  const galleryImages = useMemo(() => roomImageUrlList(room ?? undefined), [room]);

  const reviewsList = useMemo(() => {
    const pages = reviewsQuery.data?.pages ?? [];
    return pages.flatMap((p) => p.results ?? []);
  }, [reviewsQuery.data?.pages]);

  const availability = hasEmbeddedCalendar
    ? (room!.availability_calendar as AvailabilityDay[])
    : (availabilityQuery.data?.rows ?? []);

  const availabilityCalendarUnknown = hasEmbeddedCalendar
    ? false
    : (availabilityQuery.data?.endpointMissing ?? false) || availabilityQuery.isError;

  const availabilityDays = availability.map((d) => ({
    date: d.date,
    status: d.status ?? (d.available ? "available" : "booked"),
    price: d.price,
  }));

  const relatedRooms = (relatedQuery.data?.results ?? [])
    .filter((r) => r.id !== room?.id)
    .slice(0, 6);

  const onRefresh = useCallback(() => {
    roomQuery.refetch();
    availabilityQuery.refetch();
    reviewsQuery.refetch();
  }, [roomQuery, availabilityQuery, reviewsQuery]);

  return {
    roomIdOk,
    room,
    galleryImages,
    availabilityDays,
    availabilityCalendarUnknown,
    reviewsList,
    relatedRooms,
    hasNextReviewsPage: reviewsQuery.hasNextPage,
    fetchNextReviewsPage: reviewsQuery.fetchNextPage,
    isFetchingNextReviews: reviewsQuery.isFetchingNextPage,
    isLoading: roomQuery.isLoading,
    isError: roomQuery.isError,
    error: roomQuery.error,
    isRefetching: roomQuery.isRefetching,
    refetch: roomQuery.refetch,
    onRefresh,
  };
}
