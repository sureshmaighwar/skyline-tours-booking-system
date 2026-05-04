/**
 * Format a `Date` as `YYYY-MM-DD` in the user's **local** calendar.
 * Do not use `toISOString().split("T")[0]` for booking dates — that is UTC and can
 * shift the day for positive offsets (e.g. Asia), breaking availability and checkout URLs.
 */
export function toYmdLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
