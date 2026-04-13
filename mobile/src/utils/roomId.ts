/**
 * Room detail URLs use the API `id` (UUID) or legacy numeric PK.
 * Reject route-like slugs (e.g. "system-health") so we never call GET /rooms/<slug>/ by mistake.
 */

const UUID_RE =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/i;

/** Paths that must not be treated as room identifiers (reserved API / app segments). */
const RESERVED_ROOM_LOOKUP = new Set(
  [
    "system-health",
    "admin",
    "featured",
    "types",
    "amenities",
    "availability",
    "availability-check",
    "logs",
    "metrics",
    "alerts",
    "settings",
  ].map((s) => s.toLowerCase())
);

function isReservedSlug(s: string): boolean {
  return RESERVED_ROOM_LOOKUP.has(s.trim().toLowerCase());
}

/**
 * True if `id` is a valid public room lookup: UUID (v1–v5), positive integer string, or reserved-slug rejection.
 */
export function isValidRoomLookupId(id: string | number | undefined | null): boolean {
  if (id == null || id === "") return false;
  const s = String(id).trim();
  if (s.length === 0) return false;
  if (isReservedSlug(s)) return false;
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return Number.isFinite(n) && n > 0;
  }
  return UUID_RE.test(s);
}

/**
 * @deprecated Use {@link isValidRoomLookupId}. Kept for gradual migration; now allows UUIDs too.
 */
export function isValidNumericRoomId(id: string | number | undefined | null): boolean {
  return isValidRoomLookupId(id);
}

export function requireValidRoomId(id: string | number): void {
  if (!isValidRoomLookupId(id)) {
    const err = new Error("Invalid room identifier") as Error & { code?: string };
    err.code = "INVALID_ROOM_ID";
    throw err;
  }
}
