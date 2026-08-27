import { useState, useCallback, useEffect } from "react";

import { addDays, startOfDay } from "date-fns";

export interface UseRoomBookingStateOptions {
  minStayNights?: number;
  enabled?: boolean;
}

export function useRoomBookingState(options: UseRoomBookingStateOptions = {}) {
  const minStay = Math.max(1, options.minStayNights ?? 1);
  const enabled = options.enabled !== false;

  const [checkIn, setCheckIn] = useState(() => startOfDay(new Date()));
  const [checkOut, setCheckOut] = useState(() => addDays(startOfDay(new Date()), 1));
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [mobileBookingExpanded, setMobileBookingExpanded] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const a = startOfDay(checkIn);
    const b = startOfDay(checkOut);
    const minB = addDays(a, minStay);
    if (b.getTime() <= a.getTime() || b.getTime() < minB.getTime()) {
      setCheckOut(minB);
    }
  }, [checkIn, checkOut, minStay, enabled]);

  const setCheckInNormalized = useCallback(
    (d: Date) => {
      setCheckIn(d);
      setCheckOut((prev) => {
        const minB = addDays(startOfDay(d), minStay);
        const pb = startOfDay(prev);
        if (pb.getTime() <= startOfDay(d).getTime() || pb.getTime() < minB.getTime()) {
          return minB;
        }
        return prev;
      });
    },
    [minStay]
  );

  return {
    checkIn,
    checkOut,
    setCheckIn: setCheckInNormalized,
    setCheckOut,
    adults,
    children,
    setAdults,
    setChildren,
    showBreakdown,
    setShowBreakdown,
    mobileBookingExpanded,
    setMobileBookingExpanded,
  };
}
