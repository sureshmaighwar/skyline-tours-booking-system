/**
 * Human-readable CardLock sync payloads (GuestInfo, CardInfo, RoomInfo, CKCard, etc.).
 */

export type DetailRow = {
  key: string;
  label: string;
  value: string;
  icon: string;
};

const KEY_LABELS: Record<string, string> = {
  ID: "Record ID",
  CNo: "Card number",
  Name: "Guest / name",
  Holder: "Guest name",
  BldRoomNo: "Room (CardLock)",
  RoomNo: "Room number",
  room_no: "Room number",
  CardID: "Card ID",
  Status: "Status",
  FKTime: "Valid from",
  GoTime: "Valid until",
  CardData: "Card data",
  _deleted: "Removed from lock",
  Sex: "Sex",
  Flag: "Flag",
  Price: "Price",
  GoTimeUTC: "Valid until (UTC)",
  FKTimeUTC: "Valid from (UTC)",
};

const TABLE_KEY_ORDER: Record<string, string[]> = {
  guestinfo: ["Name", "BldRoomNo", "RoomNo", "CNo", "CardID", "Price", "Sex", "Flag", "ID"],
  cardinfo: ["Holder", "BldRoomNo", "RoomNo", "Status", "CardID", "FKTime", "GoTime", "ID", "_deleted", "CardData"],
  roominfo: ["RoomNo", "BldRoomNo", "ID", "Status"],
  ckcard: ["Name", "Holder", "BldRoomNo", "RoomNo", "CardID", "Status", "ID"],
};

function normTable(table: string): string {
  return table.replace(/\s+/g, "").toLowerCase();
}

function formatValue(key: string, raw: unknown): string {
  if (raw === null || raw === undefined) return "—";
  if (typeof raw === "boolean") return raw ? "Yes" : "No";
  if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
    const o = raw as Record<string, unknown>;
    const parts = Object.entries(o)
      .slice(0, 5)
      .map(([k, v]) => `${k}: ${v === null || v === undefined ? "—" : String(v)}`);
    const more = Object.keys(o).length > 5 ? " …" : "";
    return parts.length ? parts.join(" · ") + more : "—";
  }
  if (Array.isArray(raw)) {
    return raw.length ? raw.slice(0, 8).map((x) => String(x)).join(", ") + (raw.length > 8 ? " …" : "") : "—";
  }
  const s = String(raw).trim();
  if (!s) return "—";
  const kl = key.toLowerCase();
  if (kl === "carddata" && s.length > 36) {
    return `Credential payload (${s.length} characters)`;
  }
  if (kl.includes("time") && /^\d+$/.test(s)) {
    const n = Number(s);
    if (!Number.isNaN(n) && n > 1e12) {
      try {
        return new Date(n).toLocaleString();
      } catch {
        /* fall through */
      }
    }
  }
  if (s.length > 160) return `${s.slice(0, 157)}…`;
  return s;
}

function resolveDataKey(data: Record<string, unknown>, want: string): string | null {
  if (want in data) return want;
  const w = want.toLowerCase();
  const hit = Object.keys(data).find((k) => k.toLowerCase() === w);
  return hit ?? null;
}

function iconForKey(key: string): string {
  const k = key.toLowerCase();
  if (k.includes("room") || k === "bldroomno") return "door";
  if (k.includes("name") || k.includes("holder")) return "account";
  if (k.includes("card")) return "credit-card-outline";
  if (k.includes("time")) return "clock-outline";
  if (k.includes("status") || k.includes("flag")) return "information-outline";
  if (k.includes("price")) return "cash";
  if (k.includes("sex")) return "human-male-female";
  if (k === "id" || k === "cno") return "identifier";
  if (k.includes("delete")) return "delete-outline";
  return "circle-small";
}

export function extractPrimaryRoomNo(data: Record<string, unknown> | undefined): string | null {
  if (!data || typeof data !== "object") return null;
  for (const want of ["BldRoomNo", "RoomNo", "RoomNumber", "room_number", "room_no"]) {
    const dk = resolveDataKey(data, want);
    if (!dk) continue;
    const v = data[dk];
    if (v != null && String(v).trim() !== "") return String(v).trim();
  }
  return null;
}

export function summarizePayloadPreview(data: Record<string, unknown> | undefined): string | null {
  if (!data || typeof data !== "object") return null;
  const room = extractPrimaryRoomNo(data);
  const nameK = resolveDataKey(data, "Name") ?? resolveDataKey(data, "Holder");
  const name = nameK ? data[nameK] : undefined;
  const parts: string[] = [];
  if (name != null && String(name).trim()) parts.push(String(name).trim());
  if (room) parts.push(`Room ${room}`);
  if (parts.length) return parts.slice(0, 2).join(" · ");
  const firstKey = Object.keys(data).find((k) => data[k] != null && String(data[k]).trim());
  if (firstKey) return `${KEY_LABELS[firstKey] ?? firstKey}: ${formatValue(firstKey, data[firstKey])}`;
  return null;
}

const ALWAYS_SHOW_KEYS = new Set(["id", "cno", "cardid", "name", "holder", "bldroomno", "roomno", "status", "roomnumber"]);

export function buildCardLockDetailRows(
  sourceTable: string,
  data: Record<string, unknown> | undefined,
  options?: { skipEmpty?: boolean }
): DetailRow[] {
  if (!data || typeof data !== "object") return [];
  const skipEmpty = options?.skipEmpty ?? true;
  const table = normTable(sourceTable);
  const preferred = TABLE_KEY_ORDER[table] ?? [];
  const seen = new Set<string>();
  const rows: DetailRow[] = [];

  const pushRow = (dk: string, labelBase: string) => {
    const val = formatValue(dk, data[dk]);
    if (skipEmpty && val === "—" && !ALWAYS_SHOW_KEYS.has(dk.toLowerCase())) return;
    rows.push({
      key: dk,
      label: labelBase,
      value: val,
      icon: iconForKey(dk),
    });
  };

  for (const key of preferred) {
    const dk = resolveDataKey(data, key);
    if (!dk) continue;
    seen.add(dk);
    pushRow(dk, KEY_LABELS[key] ?? KEY_LABELS[dk] ?? dk.replace(/([A-Z])/g, " $1").trim());
  }

  const rest = Object.keys(data)
    .filter((k) => !seen.has(k))
    .sort((a, b) => a.localeCompare(b));

  for (const key of rest) {
    seen.add(key);
    pushRow(key, KEY_LABELS[key] ?? key.replace(/([A-Z])/g, " $1").trim());
  }

  return rows;
}

/** Compare CardLock room strings to Stayline `room_number` (trim + case-insensitive). */
export function normalizeRoomNoForMatch(s: string): string {
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Turn `card_deleted` into "Card deleted" for UI. */
export function humanizeEventType(eventType: string): string {
  if (!eventType) return "";
  return eventType
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function eventVisualTone(eventType: string): { bg: string; fg: string; label: string } {
  const e = eventType.toLowerCase();
  if (e.includes("delete") || e.includes("removed")) {
    return { bg: "#fee2e2", fg: "#991b1b", label: "Removed" };
  }
  if (e.includes("insert") || e.includes("create") || e.includes("add")) {
    return { bg: "#d1fae5", fg: "#065f46", label: "Added" };
  }
  if (e.includes("change") || e.includes("update") || e.includes("status")) {
    return { bg: "#fef3c7", fg: "#92400e", label: "Updated" };
  }
  return { bg: "#e0e7ff", fg: "#3730a3", label: "Sync" };
}

export function tableIcon(sourceTable: string): string {
  const t = normTable(sourceTable);
  if (t.includes("guest")) return "account-heart-outline";
  if (t.includes("card")) return "credit-card-multiple-outline";
  if (t.includes("room")) return "door-sliding";
  if (t.includes("ckcard")) return "card-account-details-outline";
  return "database-outline";
}
