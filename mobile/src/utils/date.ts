/**
 * Date utilities: formatDate, formatDateTime, getNights, isDateAvailable.
 * Uses date-fns with enUS locale (ar/ur use en for consistent web bundling).
 */
import { format, formatDistanceToNow, differenceInDays, parseISO } from "date-fns";
import { enUS } from "date-fns/locale";

export function formatDate(date: Date | string, _locale = "en"): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return format(d, "PPP", { locale: enUS });
}

export function formatDateTime(date: Date | string, _locale = "en"): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return format(d, "PPp", { locale: enUS });
}

export function formatShortDate(date: Date | string): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return format(d, "yyyy-MM-dd");
}

export function getNights(checkIn: Date | string, checkOut: Date | string): number {
  const inDate = typeof checkIn === "string" ? parseISO(checkIn) : checkIn;
  const outDate = typeof checkOut === "string" ? parseISO(checkOut) : checkOut;
  return Math.max(0, differenceInDays(outDate, inDate));
}

export function isDateAvailable(
  date: Date | string,
  availableDates: Array<{ date: string; available: boolean }>
): boolean {
  const d = typeof date === "string" ? date : formatShortDate(date);
  const entry = availableDates.find((e) => e.date === d);
  return entry?.available ?? false;
}

export function formatRelative(date: Date | string, _baseDate = new Date(), _locale = "en"): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return formatDistanceToNow(d, { addSuffix: true, locale: enUS });
}
