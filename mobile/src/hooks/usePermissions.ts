/**
 * usePermissions: check user permissions from role. hasPermission('rooms', 'add').
 */
import { useCallback, useEffect } from "react";

import type { AuthState } from "@/shared";
import { useAuthStore } from "@/store/authStore";
import { usePermissionsStore } from "@/store/permissionsStore";
import type { PermissionResource, PermissionAction } from "@/store/permissionsStore";

const ROLE_PERMISSIONS: Record<string, Record<PermissionResource, PermissionAction[]>> = {
  super_admin: {
    rooms: ["view", "add", "edit", "delete", "manage"],
    bookings: ["view", "add", "edit", "delete", "cancel", "manage"],
    customers: ["view", "add", "edit", "delete", "manage"],
    reports: ["view", "manage"],
    roles: ["view", "add", "edit", "delete", "manage"],
    settings: ["view", "edit", "manage"],
    admin: ["view", "manage"],
  },
  manager: {
    rooms: ["view", "add", "edit", "manage"],
    bookings: ["view", "add", "edit", "cancel", "manage"],
    customers: ["view", "edit", "manage"],
    reports: ["view", "manage"],
    roles: ["view"],
    settings: ["view", "edit"],
    admin: ["view"],
  },
  receptionist: {
    rooms: ["view"],
    bookings: ["view", "add", "edit", "cancel"],
    customers: ["view"],
    reports: ["view"],
    roles: [],
    settings: ["view"],
    admin: ["view"],
  },
  maintenance: {
    rooms: ["view", "edit"],
    bookings: ["view"],
    customers: [],
    reports: [],
    roles: [],
    settings: [],
    admin: ["view"],
  },
  customer: {
    rooms: ["view"],
    bookings: ["view", "add", "cancel"],
    customers: [],
    reports: [],
    roles: [],
    settings: [],
    admin: [],
  },
};

const DEFAULT_PERMISSIONS: Record<PermissionResource, PermissionAction[]> = {
  rooms: ["view"],
  bookings: ["view", "add", "cancel"],
  customers: [],
  reports: [],
  roles: [],
  settings: [],
  admin: [],
};

function getPermissionsForRole(role: string | undefined): Record<PermissionResource, PermissionAction[]> {
  if (!role) return DEFAULT_PERMISSIONS;
  return ROLE_PERMISSIONS[role] ?? DEFAULT_PERMISSIONS;
}

export function usePermissions() {
  const user = useAuthStore((s: AuthState) => s.user);
  const role = user?.role ?? "customer";
  const { permissions, setPermissions } = usePermissionsStore();

  useEffect(() => {
    setPermissions(getPermissionsForRole(role));
  }, [role, setPermissions]);

  const hasPermission = useCallback(
    (resource: PermissionResource, action: PermissionAction): boolean => {
      const actions = permissions[resource];
      if (!actions) return false;
      return actions.includes(action) || actions.includes("manage");
    },
    [permissions]
  );

  const isAdmin = useCallback(() => hasPermission("admin", "view"), [hasPermission]);

  return { hasPermission, isAdmin, permissions, role };
}

export type { PermissionResource, PermissionAction };
