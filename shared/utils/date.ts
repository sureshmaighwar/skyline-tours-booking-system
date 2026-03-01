import { format, formatDistanceToNow, parseISO, differenceInDays, isValid } from "date-fns";

export function formatDate(date: string | Date): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return isValid(d) ? format(d, "MMM d, yyyy") : "";
}

export function formatDateTime(date: string | Date): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return isValid(d) ? format(d, "MMM d, yyyy h:mm a") : "";
}

export function getNights(checkIn: string | Date, checkOut: string | Date): number {
  const start = typeof checkIn === "string" ? parseISO(checkIn) : checkIn;
  const end = typeof checkOut === "string" ? parseISO(checkOut) : checkOut;
  return isValid(start) && isValid(end) ? Math.max(0, differenceInDays(end, start)) : 0;
}

export function isDateAvailable(
  date: string | Date,
  availableDates: (string | Date)[]
): boolean {
  const d = typeof date === "string" ? parseISO(date) : date;
  if (!isValid(d)) return false;
  const dTime = d.getTime();
  return availableDates.some((ad) => {
    const a = typeof ad === "string" ? parseISO(ad) : ad;
    return isValid(a) && a.getTime() === dTime;
  });
}

export function formatRelative(date: string | Date): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return isValid(d) ? formatDistanceToNow(d, { addSuffix: true }) : "";
}
