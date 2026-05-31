/** Column definitions and sort mapping for admin room inventory table. */
export const ROOM_TABLE_COL_ORDER = [
  "number",
  "name",
  "type",
  "floor",
  "price",
  "status",
  "available",
] as const;

export type RoomTableColId = (typeof ROOM_TABLE_COL_ORDER)[number];

export const ROOM_SORT_FIELD: Record<string, string> = {
  number: "room_number",
  floor: "floor_number",
  price: "websites_price_per_night",
  available: "is_available",
};

export const ROOM_COL_WIDTH: Record<string, number> = {
  select: 44,
  number: 96,
  name: 260,
  type: 128,
  floor: 80,
  price: 112,
  status: 112,
  available: 88,
  actions: 200,
};

export const ROOM_COL_FLEX: Record<string, number> = {
  number: 0.85,
  name: 2.4,
  type: 1.05,
  floor: 0.7,
  price: 1,
  status: 1,
  available: 0.8,
};

/** Minimum width when horizontal scroll is required (narrow viewports). */
export function roomTableMinWidth(): number {
  return (
    ROOM_COL_WIDTH.select +
    ROOM_TABLE_COL_ORDER.reduce((sum, col) => sum + ROOM_COL_WIDTH[col], 0) +
    ROOM_COL_WIDTH.actions
  );
}

export function toggleRoomOrdering(current: string | undefined, colId: string): string {
  const field = ROOM_SORT_FIELD[colId];
  if (!field) return current ?? "floor_number";
  if (current === field) return `-${field}`;
  if (current === `-${field}`) return field;
  return field;
}

export function roomTypeDisplay(item: Record<string, unknown>): string {
  const rt = item.room_type;
  if (rt && typeof rt === "object" && rt !== null) {
    const o = rt as { type?: string; name?: string };
    return o.type ?? o.name ?? "";
  }
  return String(item.room_type_name ?? "");
}

export function roomNameDisplay(item: Record<string, unknown>): string {
  const n = item.room_name;
  if (typeof n === "string" && n.trim()) return n.trim();
  const d = item.description;
  return typeof d === "string" ? d : "";
}

export function isRoomListed(row: { is_available?: boolean }): boolean {
  return row.is_available !== false;
}
