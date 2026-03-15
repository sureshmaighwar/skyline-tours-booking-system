/**
 * Zustand store for permissions derived from user role (or future API).
 */
import { create } from "zustand";

export type PermissionResource = "rooms" | "bookings" | "customers" | "reports" | "roles" | "settings" | "admin";
export type PermissionAction = "view" | "add" | "edit" | "delete" | "cancel" | "manage";

export interface PermissionsState {
  permissions: Record<PermissionResource, PermissionAction[]>;
  setPermissions: (p: Record<PermissionResource, PermissionAction[]>) => void;
}

const defaultPerms: Record<PermissionResource, PermissionAction[]> = {
  rooms: ["view"],
  bookings: ["view", "add", "cancel"],
  customers: [],
  reports: [],
  roles: [],
  settings: [],
  admin: [],
};

export const usePermissionsStore = create<PermissionsState>((set) => ({
  permissions: defaultPerms,
  setPermissions: (permissions) => set({ permissions }),
}));
