import { formatCurrency } from "@/utils/currency";

export const CATALOG_SEARCH_DEBOUNCE_MS = 180;

/** Show em dash when price is null/undefined; otherwise format USD. */
export function formatOptionalPrice(amount: number | string | null | undefined): string {
  if (amount == null || amount === "") return "—";
  const n = typeof amount === "string" ? parseFloat(amount) : amount;
  if (Number.isNaN(n)) return "—";
  return formatCurrency(n);
}

export function toggleOrdering(current: string, field: string): string {
  if (current === field) return `-${field}`;
  if (current === `-${field}`) return field;
  return field;
}

export function sortIndicator(ordering: string, field: string): "asc" | "desc" | null {
  if (ordering === field) return "asc";
  if (ordering === `-${field}`) return "desc";
  return null;
}

/** Listed count primary; show total in parentheses when different. */
export function formatRoomTypeCount(listed?: number | null, total?: number | null): string {
  const listedN = listed ?? 0;
  const totalN = total ?? listedN;
  if (totalN > listedN) return `${listedN} (${totalN} total)`;
  return String(listedN);
}
