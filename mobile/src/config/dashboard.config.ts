/**
 * Role-based dashboard redirects, permissions, and menu definitions.
 * Keys use API / DB values (e.g. super_admin) from user_type.type / user.role.
 */
import type { User, UserTypeRef } from "@/shared";

export interface MenuItem {
  id: string;
  title: string;
  icon: string;
  path: string;
  /** Role keys that may see this item (snake_case, matches UserRole values). */
  roles: string[];
}

export interface DashboardConfig {
  /** Display label */
  role: string;
  redirectPath: string;
  permissions: string[];
  menuItems: MenuItem[];
}

export const ADMIN_OPERATIONAL_ROLES = ["super_admin", "manager", "receptionist"] as const;
export const STAFF_PORTAL_ROLES = ["staff", "housekeeping", "maintenance"] as const;

/** Map (admin) route path to Expo Router tab `name` (top-level segment under (admin)). */
export function adminPathToTabScreen(path: string): string | null {
  if (!path.startsWith("/(admin)")) return null;
  if (path === "/(admin)" || path === "/(admin)/") return "index";
  const trimmed = path.replace(/\/$/, "");
  const parts = trimmed.split("/").filter(Boolean);
  if (parts.length < 2) return "index";
  if (parts[0] !== "(admin)") return null;
  const screen = parts[1];
  if (!screen || parts.length > 2) return null;
  return screen;
}

export function normalizeRoleKey(role: string): string {
  return role.trim().toLowerCase().replace(/\s+/g, "_");
}

export function resolveRoleFromUser(user: User | null): string {
  if (!user) return "customer";
  const ut = user.user_type;
  const raw =
    typeof ut === "string"
      ? ut
      : ut && typeof ut === "object" && "type" in ut
        ? (ut as UserTypeRef).type
        : user.role ?? "customer";
  return normalizeRoleKey(String(raw));
}

export const DASHBOARD_CONFIGS: Record<string, DashboardConfig> = {
  super_admin: {
    role: "Super Admin",
    redirectPath: "/(admin)/dashboard",
    permissions: ["*"],
    menuItems: [
      { id: "dashboard", title: "Dashboard", icon: "dashboard", path: "/(admin)/dashboard", roles: ["super_admin", "manager"] },
      { id: "rooms", title: "Rooms", icon: "home", path: "/(admin)/rooms", roles: ["super_admin", "manager", "receptionist"] },
      { id: "reservations", title: "Reservations", icon: "calendar", path: "/(admin)/reservations", roles: ["super_admin", "manager", "receptionist"] },
      { id: "users", title: "Users", icon: "people", path: "/(admin)/users", roles: ["super_admin"] },
      { id: "reports", title: "Reports", icon: "analytics", path: "/(admin)/reports", roles: ["super_admin", "manager"] },
      { id: "door-locks", title: "Door Locks", icon: "lock", path: "/(admin)/door-locks", roles: ["super_admin", "manager", "receptionist"] },
      {
        id: "maintenance",
        title: "Maintenance",
        icon: "build",
        path: "/(admin)/maintenance",
        roles: ["super_admin", "manager", "receptionist", "staff", "housekeeping", "maintenance"],
      },
      { id: "settings", title: "Settings", icon: "settings", path: "/(admin)/settings", roles: ["super_admin"] },
    ],
  },
  manager: {
    role: "Manager",
    redirectPath: "/(admin)/dashboard",
    permissions: ["view", "create", "update"],
    menuItems: [
      { id: "dashboard", title: "Dashboard", icon: "dashboard", path: "/(admin)/dashboard", roles: ["super_admin", "manager"] },
      { id: "rooms", title: "Rooms", icon: "home", path: "/(admin)/rooms", roles: ["super_admin", "manager", "receptionist"] },
      { id: "reservations", title: "Reservations", icon: "calendar", path: "/(admin)/reservations", roles: ["super_admin", "manager", "receptionist"] },
      { id: "users", title: "Users", icon: "people", path: "/(admin)/users", roles: ["super_admin", "manager"] },
      { id: "reports", title: "Reports", icon: "analytics", path: "/(admin)/reports", roles: ["super_admin", "manager"] },
      { id: "door-locks", title: "Door Locks", icon: "lock", path: "/(admin)/door-locks", roles: ["super_admin", "manager", "receptionist"] },
      {
        id: "maintenance",
        title: "Maintenance",
        icon: "build",
        path: "/(admin)/maintenance",
        roles: ["super_admin", "manager", "receptionist", "staff", "housekeeping", "maintenance"],
      },
    ],
  },
  receptionist: {
    role: "Receptionist",
    redirectPath: "/(admin)/reservations",
    permissions: ["view", "create", "update", "cancel"],
    menuItems: [
      { id: "reservations", title: "Reservations", icon: "calendar", path: "/(admin)/reservations", roles: ["super_admin", "manager", "receptionist"] },
      { id: "rooms", title: "Rooms", icon: "home", path: "/(admin)/rooms", roles: ["super_admin", "manager", "receptionist"] },
      { id: "door-locks", title: "Door Locks", icon: "lock", path: "/(admin)/door-locks", roles: ["super_admin", "manager", "receptionist"] },
      {
        id: "maintenance",
        title: "Maintenance",
        icon: "build",
        path: "/(admin)/maintenance",
        roles: ["super_admin", "manager", "receptionist", "staff", "housekeeping", "maintenance"],
      },
    ],
  },
  customer: {
    role: "Customer",
    redirectPath: "/(tabs)/profile",
    permissions: ["view_own", "create_own"],
    menuItems: [
      { id: "home", title: "Home", icon: "home", path: "/(tabs)", roles: ["customer"] },
      { id: "rooms", title: "Rooms", icon: "search", path: "/(tabs)/rooms", roles: ["customer"] },
      { id: "bookings", title: "My Bookings", icon: "calendar", path: "/(tabs)/bookings", roles: ["customer"] },
      { id: "profile", title: "Profile", icon: "person", path: "/(tabs)/profile", roles: ["customer"] },
    ],
  },
  staff: {
    role: "Staff",
    redirectPath: "/(staff)/tasks",
    permissions: ["view", "update"],
    menuItems: [
      { id: "tasks", title: "Tasks", icon: "list", path: "/(staff)/tasks", roles: ["staff"] },
      { id: "rooms", title: "Rooms", icon: "home", path: "/(staff)/rooms", roles: ["staff", "housekeeping", "maintenance"] },
    ],
  },
  housekeeping: {
    role: "Housekeeping",
    redirectPath: "/(staff)/housekeeping",
    permissions: ["view", "update_status"],
    menuItems: [
      { id: "housekeeping", title: "Housekeeping", icon: "cleaning_services", path: "/(staff)/housekeeping", roles: ["housekeeping"] },
      { id: "rooms", title: "Rooms", icon: "home", path: "/(staff)/rooms", roles: ["staff", "housekeeping", "maintenance"] },
      { id: "maintenance", title: "Maintenance Requests", icon: "build", path: "/(staff)/maintenance", roles: ["housekeeping"] },
    ],
  },
  maintenance: {
    role: "Maintenance",
    redirectPath: "/(staff)/maintenance",
    permissions: ["view", "create", "update", "complete"],
    menuItems: [
      { id: "maintenance", title: "Maintenance", icon: "build", path: "/(staff)/maintenance", roles: ["maintenance"] },
      { id: "rooms", title: "Rooms", icon: "home", path: "/(staff)/rooms", roles: ["staff", "housekeeping", "maintenance"] },
      { id: "tasks", title: "Tasks", icon: "list", path: "/(staff)/tasks", roles: ["maintenance"] },
    ],
  },
};

export function getDashboardConfig(role: string): DashboardConfig {
  const key = normalizeRoleKey(role);
  return DASHBOARD_CONFIGS[key] ?? DASHBOARD_CONFIGS.customer;
}

export function getRedirectPath(role: string): string {
  return getDashboardConfig(role).redirectPath;
}

/** Default landing route after login / when leaving the auth stack. */
export function getAuthenticatedHomeRoute(user: User | null): string {
  if (!user) return "/(tabs)";
  return getRedirectPath(resolveRoleFromUser(user));
}

export function getMenuItemsForRole(role: string): MenuItem[] {
  const key = normalizeRoleKey(role);
  const config = getDashboardConfig(key);
  return config.menuItems.filter((item) => item.roles.map(normalizeRoleKey).includes(key));
}

export function isAdminOperationalUser(user: User | null): boolean {
  if (!user) return false;
  const r = resolveRoleFromUser(user);
  return (ADMIN_OPERATIONAL_ROLES as readonly string[]).includes(r);
}

export function isStaffPortalUser(user: User | null): boolean {
  if (!user) return false;
  const r = resolveRoleFromUser(user);
  return (STAFF_PORTAL_ROLES as readonly string[]).includes(r);
}

/** Tab screen names allowed for the current role under (admin), plus super-admin-only extras. */
export function getAdminTabScreenNamesForRole(role: string, user: User | null): Set<string> {
  const key = normalizeRoleKey(role);
  const allowed = new Set<string>();
  for (const item of getMenuItemsForRole(key)) {
    const tab = adminPathToTabScreen(item.path);
    if (tab) allowed.add(tab);
  }
  if (key === "super_admin") {
    allowed.add("user-types");
    allowed.add("system-health");
    allowed.add("ota-room-mappings");
  }
  if (key === "manager" || key === "receptionist") {
    allowed.add("ota-room-mappings");
  }
  const u = user as { is_superuser?: boolean } | null;
  const showDoorLocks =
    allowed.has("door-locks") &&
    (key === "super_admin" || key === "manager" || key === "receptionist" || u?.is_superuser === true);
  if (!showDoorLocks) allowed.delete("door-locks");
  return allowed;
}

export function getAdminInitialRouteName(role: string): string {
  const key = normalizeRoleKey(role);
  if (key === "receptionist") return "reservations";
  if (key === "super_admin" || key === "manager") return "dashboard";
  return "index";
}
