/**
 * Column definitions for admin User management tables (picker + widths).
 * Actions column is always shown; only data columns are configurable.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { ReportColumnDef } from "./reportColumns";

export const CUSTOMER_TABLE_DATA_COLUMNS: ReportColumnDef[] = [
  { id: "name", label: "Name" },
  { id: "email", label: "Email" },
  { id: "type", label: "User type" },
  { id: "phone", label: "Phone" },
  { id: "joined", label: "Joined" },
  { id: "status", label: "Status" },
];

export const EMPLOYEE_TABLE_DATA_COLUMNS: ReportColumnDef[] = [
  { id: "name", label: "Name" },
  { id: "email", label: "Email" },
  { id: "type", label: "User type" },
  { id: "phone", label: "Phone" },
  { id: "joined", label: "Joined" },
  { id: "status", label: "Status" },
];

export const CUSTOMER_COL_ORDER = ["name", "email", "type", "phone", "joined", "status"] as const;
export const EMPLOYEE_COL_ORDER = ["name", "email", "type", "phone", "joined", "status"] as const;

export const COL_WIDTH: Record<string, number> = {
  name: 160,
  email: 280,
  type: 130,
  phone: 120,
  joined: 112,
  status: 108,
  actions: 228,
};

const STORAGE_CUSTOMER = "user_mgmt_cols_customers_v1";
/** Bumped so saved column sets pick up the new Phone column for employees. */
const STORAGE_EMPLOYEE = "user_mgmt_cols_employees_v2";

export async function loadUserTableColumnIds(which: "customers" | "employees", fallback: string[]): Promise<string[]> {
  try {
    const key = which === "customers" ? STORAGE_CUSTOMER : STORAGE_EMPLOYEE;
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as string[];
    const valid = parsed.filter((id) => fallback.includes(id));
    return valid.length ? valid : fallback;
  } catch {
    return fallback;
  }
}

export async function saveUserTableColumnIds(which: "customers" | "employees", ids: string[]): Promise<void> {
  try {
    const key = which === "customers" ? STORAGE_CUSTOMER : STORAGE_EMPLOYEE;
    await AsyncStorage.setItem(key, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

function joinDateStr(item: Record<string, unknown>): string {
  const raw = item.date_joined ?? item.created_at;
  if (raw == null) return "";
  const t = typeof raw === "string" ? raw : String(raw);
  return t.slice(0, 10).toLowerCase();
}

export function rowMatchesQuickFilter(item: Record<string, unknown>, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const name = [item.first_name, item.last_name].filter(Boolean).join(" ").toLowerCase();
  const email = String(item.email ?? "").toLowerCase();
  const type = String((item.user_type as { type?: string } | undefined)?.type ?? item.role ?? "").toLowerCase();
  const phone = String(item.phone ?? "").toLowerCase();
  const status = item.is_active !== false ? "active" : "blocked";
  const joined = joinDateStr(item);
  return [name, email, type, phone, status, joined].some((f) => f.includes(s));
}
