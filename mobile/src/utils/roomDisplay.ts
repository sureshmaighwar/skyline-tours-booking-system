import type { Room } from "@/shared";

export type PublicRoomLike = {
  room_name?: string | null;
  room_number?: string | null;
  room_type?: Room["room_type"] | null;
  room_type_name?: string | null;
  display_name?: string | null;
};

function resolveRoomTypeLabel(room: PublicRoomLike): string {
  const rt = room.room_type;
  if (typeof rt === "object" && rt != null) {
    const nestedName = (rt as { name?: string }).name?.trim();
    if (nestedName) return nestedName;
    const nestedType = (rt as { type?: string }).type?.trim();
    if (nestedType) return nestedType;
  }
  const typeName = room.room_type_name?.trim();
  if (typeName) return typeName;
  return "";
}

/** Customer-facing type badge/subtitle — never "Type null". */
export function getPublicRoomTypeLabel(room: PublicRoomLike): string {
  return resolveRoomTypeLabel(room);
}

/** Customer-facing title — prefers catalog name, never room_number. */
export function getPublicRoomTitle(room: PublicRoomLike): string {
  const fromApi = room.display_name?.trim();
  if (fromApi) return fromApi;

  const name = room.room_name?.trim();
  if (name) return name;

  const type = resolveRoomTypeLabel(room);
  if (type) return `${type} room`;

  return "Room";
}

export function getPublicRoomAccessibilityLabel(
  room: PublicRoomLike,
  price: string | number,
  t: (key: string) => string
): string {
  const title = getPublicRoomTitle(room);
  const type = getPublicRoomTypeLabel(room);
  const typePart = type && type.toLowerCase() !== title.toLowerCase() ? `, ${type}` : "";
  return `${title}${typePart}, ${price} ${t("rooms.per_night")}`;
}
