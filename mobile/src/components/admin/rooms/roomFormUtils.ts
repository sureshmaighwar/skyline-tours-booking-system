/** Shared helpers for admin room create/edit forms. */

export const STATUS_OPTIONS = ["available", "booked", "maintenance"] as const;
export type StatusSlug = (typeof STATUS_OPTIONS)[number];

export interface RoomFormState {
  room_number: string;
  floor_number: string;
  price_per_night: string;
  description: string;
  status: string;
  bed_type: string;
  room_size_sqft: string;
  bed_size: string;
  max_occupancy: string;
  number_of_beds: string;
  number_of_washrooms: string;
  imageUrls: string[];
  amenity_ids: number[];
}

export function emptyRoomForm(): RoomFormState {
  return {
    room_number: "",
    floor_number: "1",
    price_per_night: "",
    description: "",
    status: "available",
    bed_type: "",
    room_size_sqft: "300",
    bed_size: "",
    max_occupancy: "2",
    number_of_beds: "1",
    number_of_washrooms: "1",
    imageUrls: [],
    amenity_ids: [],
  };
}

export function roomTypeLabel(rt: { type?: string; name?: string }): string {
  return rt.type ?? rt.name ?? "";
}

export function sqftToM2(sqft: string): number {
  const n = parseFloat(sqft);
  if (!Number.isFinite(n) || n <= 0) return 25;
  return Math.round(n * 0.09290304 * 10) / 10;
}

export function m2ToSqft(m2: number | string | null | undefined): string {
  if (m2 == null || m2 === "") return "";
  const n = typeof m2 === "string" ? parseFloat(m2) : Number(m2);
  if (!Number.isFinite(n)) return "";
  return String(Math.round(n / 0.09290304));
}

function isHtmlOrDjangoDebugPage(text: string): boolean {
  const t = text.trim();
  return (
    t.startsWith("<!") ||
    t.includes("<!DOCTYPE") ||
    /ProgrammingError at \/api\//i.test(t) ||
    /relation .+ does not exist/i.test(t)
  );
}

function friendlyMessageFromServerError(text: string): string | null {
  if (/maintenance_schedule/i.test(text) && /does not exist/i.test(text)) {
    return (
      "Cannot delete this room: the maintenance table is missing. " +
      "Run backend migrations (python manage.py migrate maintenance) or contact support."
    );
  }
  if (/ProtectedError|bookings or other records still reference/i.test(text)) {
    return (
      "Cannot delete this room while bookings still reference it. " +
      "Cancel or reassign reservations first, or unlist the room instead."
    );
  }
  return null;
}

export function formatRoomSaveError(err: unknown): Record<string, string[]> | string {
  const ax = err as {
    response?: { data?: { message?: string; data?: unknown; success?: boolean }; status?: number; statusText?: string };
  };
  const d = ax?.response?.data as { message?: string; data?: unknown; success?: boolean } | string | undefined;
  const raw =
    (typeof d === "object" && d !== null && typeof d.message === "string" ? d.message : "") ||
    (typeof d === "string" ? d : "") ||
    ax?.response?.statusText ||
    "";
  const s = raw.trim();
  if (isHtmlOrDjangoDebugPage(s)) {
    const friendly = friendlyMessageFromServerError(s);
    if (friendly) return friendly;
    return "Server error. Check that the API is running and database migrations are up to date.";
  }
  if (s.length > 1200) {
    const friendly = friendlyMessageFromServerError(s);
    if (friendly) return friendly;
    if (/duplicate key|rooms_pkey|IntegrityError/i.test(s)) {
      return "Database id sequence is out of sync. Run backend migrations (rooms 0004) or contact support.";
    }
    return `${s.slice(0, 280)}…`;
  }
  if (d && typeof d === "object" && d !== null && "data" in d && d.data != null) {
    const inner = (d as { data: unknown }).data;
    if (typeof inner === "object" && inner !== null && !Array.isArray(inner)) {
      return inner as Record<string, string[]>;
    }
  }
  if (s) return s;
  return "Request failed. Check the server response or try again.";
}

export function fillFormFromRoom(item: Record<string, unknown>): RoomFormState {
  const imgArr = Array.isArray(item.images)
    ? (item.images as unknown[])
        .map((im) => (typeof im === "string" ? im : (im as { image_url?: string })?.image_url))
        .filter(Boolean)
    : [];
  const amenFromApi = Array.isArray(item.amenities)
    ? (item.amenities as { id?: number }[]).map((a) => a.id ?? a).filter(Boolean)
    : [];
  const staffTitle = typeof item.room_name === "string" && item.room_name.trim() ? item.room_name.trim() : "";
  return {
    room_number: String(item.room_number ?? ""),
    floor_number: String(item.floor_number ?? ""),
    price_per_night: String(item.price_per_night ?? ""),
    description: staffTitle || String(item.description ?? ""),
    status: String(item.status ?? "available"),
    bed_type: String(item.bed_type ?? ""),
    room_size_sqft: m2ToSqft(item.area_m2 as number) || (item.room_size_sqft != null ? String(item.room_size_sqft) : ""),
    bed_size: String(item.bed_size ?? ""),
    max_occupancy:
      item.capacity != null
        ? String(item.capacity)
        : item.max_occupancy != null
          ? String(item.max_occupancy)
          : "",
    number_of_beds:
      item.max_beds != null
        ? String(item.max_beds)
        : item.number_of_beds != null
          ? String(item.number_of_beds)
          : "1",
    number_of_washrooms:
      item.bathrooms != null
        ? String(item.bathrooms)
        : item.number_of_washrooms != null
          ? String(item.number_of_washrooms)
          : "1",
    imageUrls: imgArr as string[],
    amenity_ids: amenFromApi as number[],
  };
}

export function buildRoomPayload(
  form: RoomFormState,
  roomTypeId: string,
  roomTypes: { id: number }[]
): import("@/services/admin.service").CreateRoomPayload {
  const floor = parseInt(form.floor_number, 10);
  const cap = parseInt(form.max_occupancy, 10);
  const maxBeds = parseInt(form.number_of_beds, 10);
  const baths = parseInt(form.number_of_washrooms, 10);
  const validRoomTypeId = roomTypes.some((rt) => String(rt.id) === roomTypeId) ? parseInt(roomTypeId, 10) : undefined;

  return {
    room_number: form.room_number.trim(),
    room_name: form.description.trim() || undefined,
    floor_number: Number.isFinite(floor) ? floor : 1,
    capacity: Number.isFinite(cap) && cap > 0 ? cap : 2,
    max_beds: Number.isFinite(maxBeds) && maxBeds > 0 ? maxBeds : 1,
    bathrooms: Number.isFinite(baths) && baths > 0 ? baths : 1,
    area_m2: sqftToM2(form.room_size_sqft || "300"),
    price_per_night: form.price_per_night || "0",
    room_type_id: validRoomTypeId,
    status: form.status,
    is_available: form.status === "available",
    images: form.imageUrls.length ? form.imageUrls : [],
    amenity_ids: form.amenity_ids,
  };
}

export function statusSlugLabel(t: (k: string, o?: Record<string, unknown>) => string, slug: StatusSlug): string {
  if (slug === "maintenance") return t("admin.status_maintenance");
  return t(`rooms.${slug}`, { defaultValue: slug });
}
