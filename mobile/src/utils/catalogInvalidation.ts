import type { QueryClient } from "@tanstack/react-query";

/** Invalidate admin + guest room catalog queries after catalog or inventory changes. */
export function invalidateRoomCatalog(queryClient: QueryClient): void {
  queryClient.invalidateQueries({ queryKey: ["admin", "rooms"] });
  queryClient.invalidateQueries({ queryKey: ["admin", "room"] });
  queryClient.invalidateQueries({ queryKey: ["admin", "room-types"] });
  queryClient.invalidateQueries({ queryKey: ["admin-room-types"] });
  queryClient.invalidateQueries({ queryKey: ["admin", "buildings"] });
  queryClient.invalidateQueries({ queryKey: ["admin", "floors"] });
  queryClient.invalidateQueries({ queryKey: ["admin", "amenities"] });
  queryClient.invalidateQueries({ queryKey: ["admin-amenities-catalog"] });
  queryClient.invalidateQueries({ queryKey: ["admin", "rooms", "floor-options"] });
  queryClient.invalidateQueries({ queryKey: ["admin-door-locks"] });
  queryClient.invalidateQueries({ queryKey: ["rooms"] });
  queryClient.invalidateQueries({ queryKey: ["room"] });
}
