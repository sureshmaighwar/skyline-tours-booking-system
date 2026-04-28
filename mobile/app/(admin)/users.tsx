/**
 * Admin Users — user management with sub-sections (customers, employees, roles),
 * debounced search, type filters in header, scrollable data table, and scoped list refresh.
 */
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";

import {
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
  RefreshControl,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
  Modal,
  Platform,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { SearchBar, Button, ConfirmDialog, Input, PhoneInput } from "@/components/ui";
import { DEFAULT_COUNTRY } from "@/data/countries";
import { splitE164ForDisplay } from "@/utils/splitE164ForDisplay";
import { MessageDialog } from "@/components/ui/MessageDialog";
import { colors, spacing, radius, typography, shadows } from "@/components/ui/theme";
import {
  getAdminCustomers,
  getAdminRoleCounts,
  blockCustomer,
  unblockCustomer,
  getAdminCustomerById,
  createAdminCustomer,
  updateAdminCustomer,
  deleteAdminCustomer,
  getAdminEmployees,
  getAdminEmployeeById,
  createAdminEmployee,
  updateAdminEmployee,
  deleteAdminEmployee,
  blockEmployee,
  unblockEmployee,
  getAdminUserTypes,
} from "@/services/admin.service";
import { adminStyles } from "@/styles/adminStyles";
import { edgePaddingX } from "@/styles/responsive";
import { getErrorMessage } from "@/utils/errorHandler";
import { ReportColumnGrid } from "@/components/admin/ReportColumnGrid";
import {
  COL_FLEX,
  COL_WIDTH,
  CUSTOMER_COL_ORDER,
  CUSTOMER_TABLE_DATA_COLUMNS,
  EMPLOYEE_COL_ORDER,
  EMPLOYEE_TABLE_DATA_COLUMNS,
  loadUserTableColumnIds,
  rowMatchesQuickFilter,
  saveUserTableColumnIds,
} from "@/components/admin/userManagementColumns";
import {
  AdminPremiumFormModal,
  PremiumModalFieldShell,
  PremiumModalActions,
} from "@/components/admin/AdminPremiumFormModal";

type SubTab = "customers" | "employees" | "roles";

const SEARCH_DEBOUNCE_MS = 180;

const STORAGE_COLS_FALLBACK = {
  customers: [...CUSTOMER_COL_ORDER],
  employees: [...EMPLOYEE_COL_ORDER],
} as const;
const PAGE_SIZE = 20;

/** Matches `user_types.type` display labels → role slug (see backend DISPLAY_TO_ROLE_SLUG). */
const USER_TYPE_LABEL_TO_SLUG: Record<string, string> = {
  "Super Admin": "super_admin",
  Manager: "manager",
  Receptionist: "receptionist",
  Customer: "customer",
  Staff: "staff",
  Housekeeping: "housekeeping",
  Maintenance: "maintenance",
};

function roleSlugFromUserTypeLabel(label: string | undefined): string {
  if (!label) return "";
  if (USER_TYPE_LABEL_TO_SLUG[label]) return USER_TYPE_LABEL_TO_SLUG[label];
  return label.trim().toLowerCase().replace(/\s+/g, "_");
}

/** Maps column id → Django `ordering` field for admin user list APIs. */
const USER_TABLE_SORT_FIELD: Record<string, string> = {
  name: "first_name",
  email: "email",
  type: "user_type__type",
  phone: "phone",
  joined: "created_at",
  status: "is_active",
};

function buildFullPhone(dial: string, national: string): string {
  const digits = national.replace(/\D/g, "");
  if (!digits) return "";
  return `${dial}${digits}`;
}

const EMPLOYEE_ROLE_OPTIONS = ["super_admin", "manager", "receptionist", "maintenance", "staff", "housekeeping"] as const;

const ROLE_META: { key: string; label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; accent: string; scope: string }[] = [
  { key: "super_admin", label: "Super Admin", icon: "shield-crown-outline", accent: "#4f46e5", scope: "Full system access, user types, health, exports." },
  { key: "manager", label: "Manager", icon: "account-tie-outline", accent: "#0d9488", scope: "Operations, rooms, reservations, reports." },
  { key: "receptionist", label: "Receptionist", icon: "account-supervisor-outline", accent: "#2563eb", scope: "Front desk, check-in/out, locks (as allowed)." },
  { key: "maintenance", label: "Maintenance", icon: "hammer-wrench", accent: "#d97706", scope: "Work orders, room status updates." },
  { key: "customer", label: "Customer", icon: "account-outline", accent: "#64748b", scope: "Bookings, profile, self-service portal." },
];

function TableIconButton({
  name,
  color,
  bg,
  onPress,
  label,
}: {
  name: keyof typeof MaterialCommunityIcons.glyphMap;
  color: string;
  bg: string;
  onPress: () => void;
  label: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.tableIconBtn, { backgroundColor: bg }, pressed && styles.tableIconBtnPressed]}
    >
      <MaterialCommunityIcons name={name} size={18} color={color} />
    </Pressable>
  );
}

function TableDataCell({
  width,
  colId,
  fluid,
  children,
}: {
  width: number;
  colId?: string;
  fluid?: boolean;
  children: React.ReactNode;
}) {
  const flex = fluid && colId && colId !== "actions" ? COL_FLEX[colId] ?? 1 : undefined;
  const sizing =
    flex != null
      ? { flex, minWidth: width, flexShrink: 1 as const }
      : { width, maxWidth: width };
  return (
    <View style={[styles.tdCell, sizing]}>
      <View style={styles.tdCellClip}>{children}</View>
    </View>
  );
}

/** Stacked layout for phones / small tablets — avoids ultra-wide tables and cramped action columns. */
function AdminUserRowCard({
  rowDir,
  name,
  email,
  typeLabel,
  phone,
  joined,
  isActive,
  onView,
  onEdit,
  onDelete,
  onToggleBlock,
}: {
  rowDir: "row" | "row-reverse";
  name: string;
  email: string;
  typeLabel: string;
  phone: string;
  joined: string;
  isActive: boolean;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleBlock: () => void;
}) {
  const { t } = useTranslation();
  const { width: cardW } = useWindowDimensions();
  const stackMeta = cardW < 440;
  return (
    <View style={[styles.userCard, cardW < 400 && styles.userCardTight]}>
      <View style={[styles.userCardHeader, { flexDirection: rowDir }]}>
        <View style={styles.userCardTitleBlock}>
          <Text style={styles.userCardName} numberOfLines={2}>
            {name}
          </Text>
          <Text style={styles.userCardEmail} numberOfLines={2} ellipsizeMode="tail">
            {email}
          </Text>
        </View>
        <View style={[styles.statusCell, styles.userCardStatus]}>
          <View style={[styles.statusDot, { backgroundColor: isActive ? colors.success : colors.error }]} />
          <Text style={styles.tdSmall} numberOfLines={1}>
            {isActive ? t("admin.active", { defaultValue: "Active" }) : t("admin.blocked", { defaultValue: "Blocked" })}
          </Text>
        </View>
      </View>
      <View
        style={[
          styles.userCardMetaRow,
          { flexDirection: stackMeta ? "column" : rowDir },
          stackMeta && styles.userCardMetaRowStack,
        ]}
      >
        <View style={[styles.userCardMetaItem, stackMeta && styles.userCardMetaItemFull]}>
          <Text style={styles.userCardMetaLabel}>{t("admin.users_col_type_short", { defaultValue: "Type" })}</Text>
          <Text style={styles.userCardMetaValue} numberOfLines={2}>
            {typeLabel}
          </Text>
        </View>
        <View style={[styles.userCardMetaItem, stackMeta && styles.userCardMetaItemFull]}>
          <Text style={styles.userCardMetaLabel}>{t("auth.phone")}</Text>
          <Text style={[styles.userCardMetaValue, styles.userCardPhoneMono]} numberOfLines={1}>
            {phone}
          </Text>
        </View>
      </View>
      <Text style={styles.userCardJoined}>
        {t("admin.users_joined_label", { defaultValue: "Joined" })}: {joined}
      </Text>
      <View style={[styles.userCardActions, { flexDirection: rowDir }]}>
        <TableIconButton name="eye-outline" color={colors.primary} bg="#eff6ff" onPress={onView} label={t("common.view")} />
        <TableIconButton name="pencil-outline" color={colors.primaryDark} bg="#e0e7ff" onPress={onEdit} label={t("common.edit")} />
        <TableIconButton name="delete-outline" color={colors.error} bg="#fef2f2" onPress={onDelete} label={t("common.delete")} />
        <Pressable
          onPress={onToggleBlock}
          accessibilityRole="button"
          accessibilityLabel={isActive ? t("admin.block") : t("admin.unblock")}
          style={[styles.blockMini, isActive ? styles.blockMiniWarn : styles.blockMiniOk]}
        >
          <MaterialCommunityIcons name={isActive ? "lock-outline" : "lock-open-variant-outline"} size={16} color={isActive ? "#b45309" : colors.success} />
        </Pressable>
      </View>
    </View>
  );
}

function ThCell({
  colId,
  label,
  width,
  fluid,
  focused,
  onFocusCol,
  sortable,
  sortField,
  activeOrdering,
  onSortPress,
}: {
  colId: string;
  label: string;
  width: number;
  /** When true, column grows with viewport (wide screens); actions stay fixed width. */
  fluid?: boolean;
  focused: boolean;
  onFocusCol: (id: string | null) => void;
  sortable?: boolean;
  /** Django `ordering` field name (e.g. first_name, user_type__type). */
  sortField?: string;
  activeOrdering?: string;
  onSortPress?: (field: string) => void;
}) {
  const asc = sortField ? activeOrdering === sortField : false;
  const desc = sortField ? activeOrdering === `-${sortField}` : false;
  const useFlex = Boolean(fluid && colId !== "actions");
  const flexVal = useFlex ? COL_FLEX[colId] ?? 1 : undefined;
  const sizing = useFlex && flexVal != null ? { flex: flexVal, minWidth: width, flexShrink: 1 as const } : { width, maxWidth: width };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPressIn={() => onFocusCol(colId)}
      onPressOut={() => onFocusCol(null)}
      onPress={() => {
        if (sortable && sortField && onSortPress) onSortPress(sortField);
      }}
      style={[styles.thCell, sizing, focused && styles.thCellFocused]}
    >
      <View style={styles.thInner}>
        <Text style={styles.thText}>{label}</Text>
        {sortable && sortField ? (
          <MaterialCommunityIcons
            name={desc ? "sort-descending" : asc ? "sort-ascending" : "sort-variant"}
            size={14}
            color={asc || desc ? "#fde68a" : "rgba(255,255,255,0.55)"}
          />
        ) : null}
      </View>
    </Pressable>
  );
}

function formatJoinedCell(raw: unknown): string {
  if (raw == null) return "—";
  const s = typeof raw === "string" ? raw : String(raw);
  if (s.length >= 10) return s.slice(0, 10);
  return s || "—";
}

export default function AdminUsersScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ tab?: string | string[] }>();
  const { width } = useWindowDimensions();
  const isNarrow = width < 560;
  /** Card list instead of wide table — comfortable on phones and small tablets. */
  const compactUserList = width < 768;
  /** Show native / web scrollbar so users discover horizontal scroll on the data table. */
  const showTableHScrollIndicator = width < 1280;
  const isWideBento = width >= 800;
  /** Tighter gutters on very small phones so content uses full width. */
  const screenPadX = edgePaddingX(width);
  const listScrollRef = useRef<ScrollView>(null);
  const urlTabAppliedRef = useRef(false);
  const queryClient = useQueryClient();

  const [subTab, setSubTab] = useState<SubTab>("customers");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [confirmState, setConfirmState] = useState<{
    visible: boolean;
    id: string;
    isActive: boolean;
    scope: "customer" | "employee";
  }>({
    visible: false,
    id: "",
    isActive: true,
    scope: "customer",
  });
  const [deleteCustomerId, setDeleteCustomerId] = useState<string | null>(null);
  const [customerModal, setCustomerModal] = useState<"add" | "view" | "edit" | null>(null);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [customerForm, setCustomerForm] = useState({ email: "", first_name: "", last_name: "", phone: "" });
  const [employeeModal, setEmployeeModal] = useState<"add" | "view" | "edit" | null>(null);
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [employeeForm, setEmployeeForm] = useState({
    email: "",
    first_name: "",
    last_name: "",
    phone: "",
    password: "",
    role: "receptionist",
  });
  const [deleteEmployeeId, setDeleteEmployeeId] = useState<string | null>(null);
  const [customersPage, setCustomersPage] = useState(1);
  const [employeesPage, setEmployeesPage] = useState(1);
  const [customerUserTypeId, setCustomerUserTypeId] = useState<number | undefined>();
  const [employeeUserTypeId, setEmployeeUserTypeId] = useState<number | undefined>();
  const [errorDialog, setErrorDialog] = useState<{ title: string; message: string } | null>(null);
  const [infoDialog, setInfoDialog] = useState<{ title: string; message: string } | null>(null);
  const [customerPhoneDial, setCustomerPhoneDial] = useState(DEFAULT_COUNTRY.dialCode);
  const [customerPhoneNational, setCustomerPhoneNational] = useState("");
  const [employeePhoneDial, setEmployeePhoneDial] = useState(DEFAULT_COUNTRY.dialCode);
  const [employeePhoneNational, setEmployeePhoneNational] = useState("");
  const editingCustomerIdRef = useRef<string | null>(null);
  const editingEmployeeIdRef = useRef<string | null>(null);
  const [tableQuickFilterCustomers, setTableQuickFilterCustomers] = useState("");
  const [tableQuickFilterEmployees, setTableQuickFilterEmployees] = useState("");
  const [columnPicker, setColumnPicker] = useState<null | "customers" | "employees">(null);
  const [customerColIds, setCustomerColIds] = useState<string[]>([...STORAGE_COLS_FALLBACK.customers]);
  const [employeeColIds, setEmployeeColIds] = useState<string[]>([...STORAGE_COLS_FALLBACK.employees]);
  const [focusedTh, setFocusedTh] = useState<string | null>(null);
  const [customerOrdering, setCustomerOrdering] = useState<string | undefined>(undefined);
  const [employeeOrdering, setEmployeeOrdering] = useState<string | undefined>(undefined);
  const [customerJoinedFrom, setCustomerJoinedFrom] = useState("");
  const [customerJoinedTo, setCustomerJoinedTo] = useState("");
  const [employeeJoinedFrom, setEmployeeJoinedFrom] = useState("");
  const [employeeJoinedTo, setEmployeeJoinedTo] = useState("");

  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);

  editingCustomerIdRef.current = editingCustomerId;
  editingEmployeeIdRef.current = editingEmployeeId;

  useEffect(() => {
    const tmr = setTimeout(() => setDebouncedSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(tmr);
  }, [searchInput]);

  useEffect(() => {
    setCustomersPage(1);
    setEmployeesPage(1);
  }, [debouncedSearch]);

  useEffect(() => {
    setCustomersPage(1);
  }, [customerOrdering, customerJoinedFrom, customerJoinedTo, customerUserTypeId]);

  useEffect(() => {
    setEmployeesPage(1);
  }, [employeeOrdering, employeeJoinedFrom, employeeJoinedTo, employeeUserTypeId]);

  useEffect(() => {
    setCustomersPage(1);
    setEmployeesPage(1);
    setSearchInput("");
    setDebouncedSearch("");
    setCustomerUserTypeId(undefined);
    setEmployeeUserTypeId(undefined);
    setTableQuickFilterCustomers("");
    setTableQuickFilterEmployees("");
    setCustomerOrdering(undefined);
    setEmployeeOrdering(undefined);
    setCustomerJoinedFrom("");
    setCustomerJoinedTo("");
    setEmployeeJoinedFrom("");
    setEmployeeJoinedTo("");
    setCustomerModal(null);
    setEditingCustomerId(null);
    setEmployeeModal(null);
    setEditingEmployeeId(null);
    setCustomerPhoneDial(DEFAULT_COUNTRY.dialCode);
    setCustomerPhoneNational("");
    setEmployeePhoneDial(DEFAULT_COUNTRY.dialCode);
    setEmployeePhoneNational("");
  }, [subTab]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [c, e] = await Promise.all([
        loadUserTableColumnIds("customers", [...STORAGE_COLS_FALLBACK.customers]),
        loadUserTableColumnIds("employees", [...STORAGE_COLS_FALLBACK.employees]),
      ]);
      if (!cancelled) {
        setCustomerColIds(c);
        setEmployeeColIds(e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    listScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [
    subTab,
    customersPage,
    employeesPage,
    customerUserTypeId,
    employeeUserTypeId,
    customerOrdering,
    employeeOrdering,
    customerJoinedFrom,
    customerJoinedTo,
    employeeJoinedFrom,
    employeeJoinedTo,
  ]);

  useEffect(() => {
    if (urlTabAppliedRef.current) return;
    const raw = params.tab;
    const tab = Array.isArray(raw) ? raw[0] : raw;
    if (!tab) return;
    urlTabAppliedRef.current = true;
    if (tab === "employees") setSubTab("employees");
    else if (tab === "roles") setSubTab("roles");
    else if (tab === "customers") setSubTab("customers");
  }, [params.tab]);

  const customerJoinedFromParam = customerJoinedFrom.trim() || undefined;
  const customerJoinedToParam = customerJoinedTo.trim() || undefined;
  const employeeJoinedFromParam = employeeJoinedFrom.trim() || undefined;
  const employeeJoinedToParam = employeeJoinedTo.trim() || undefined;

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: [
      "admin",
      "customers",
      debouncedSearch,
      customersPage,
      customerUserTypeId,
      customerOrdering,
      customerJoinedFromParam,
      customerJoinedToParam,
    ],
    queryFn: () =>
      getAdminCustomers({
        page: customersPage,
        page_size: PAGE_SIZE,
        search: debouncedSearch || undefined,
        user_type_id: customerUserTypeId,
        ordering: customerOrdering || undefined,
        joined_from: customerJoinedFromParam,
        joined_to: customerJoinedToParam,
      }),
    enabled: subTab === "customers",
    placeholderData: (p) => p,
  });

  const {
    data: employeesData,
    isLoading: employeesLoading,
    isRefetching: employeesRefetching,
    refetch: refetchEmployees,
  } = useQuery({
    queryKey: [
      "admin",
      "employees",
      debouncedSearch,
      employeesPage,
      employeeUserTypeId,
      employeeOrdering,
      employeeJoinedFromParam,
      employeeJoinedToParam,
    ],
    queryFn: () =>
      getAdminEmployees({
        page: employeesPage,
        page_size: PAGE_SIZE,
        search: debouncedSearch || undefined,
        user_type_id: employeeUserTypeId,
        ordering: employeeOrdering || undefined,
        joined_from: employeeJoinedFromParam,
        joined_to: employeeJoinedToParam,
      }),
    enabled: subTab === "employees",
    placeholderData: (p) => p,
  });

  const { data: userTypesData } = useQuery({
    queryKey: ["admin", "user-types", "filter"],
    queryFn: () => getAdminUserTypes({ page_size: 100 }),
    enabled: subTab === "employees" || subTab === "customers",
  });

  const customerTypeChips = useMemo(
    () => (userTypesData?.results ?? []).filter((ut: { type?: string }) => roleSlugFromUserTypeLabel(ut?.type) === "customer"),
    [userTypesData]
  );
  const employeeTypeChips = useMemo(
    () => (userTypesData?.results ?? []).filter((ut: { type?: string }) => roleSlugFromUserTypeLabel(ut?.type) !== "customer"),
    [userTypesData]
  );

  const { data: roleCounts = {} } = useQuery({
    queryKey: ["admin", "role-counts"],
    queryFn: getAdminRoleCounts,
    enabled: subTab === "roles",
  });

  const { data: customerDetail } = useQuery({
    queryKey: ["admin", "customer", editingCustomerId],
    queryFn: () => getAdminCustomerById(editingCustomerId!),
    enabled: !!editingCustomerId && (customerModal === "view" || customerModal === "edit"),
    retry: (failureCount, err) => {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 401 || status === 403) return false;
      return failureCount < 2;
    },
  });

  const { data: employeeDetail } = useQuery({
    queryKey: ["admin", "employee", editingEmployeeId],
    queryFn: () => getAdminEmployeeById(editingEmployeeId!),
    enabled: !!editingEmployeeId && (employeeModal === "view" || employeeModal === "edit"),
    retry: (failureCount, err) => {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 401 || status === 403) return false;
      return failureCount < 2;
    },
  });

  const onMutationError = useCallback((err: unknown) => {
    setErrorDialog({ title: t("common.error"), message: getErrorMessage(err) });
  }, [t]);

  const blockMutation = useMutation({
    mutationFn: (id: string) => blockCustomer(id),
    onSuccess: () => {
      setConfirmState((s) => ({ ...s, visible: false }));
      queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
    },
    onError: onMutationError,
  });
  const unblockMutation = useMutation({
    mutationFn: (id: string) => unblockCustomer(id),
    onSuccess: () => {
      setConfirmState((s) => ({ ...s, visible: false }));
      queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
    },
    onError: onMutationError,
  });
  const blockEmployeeMutation = useMutation({
    mutationFn: (id: string) => blockEmployee(id),
    onSuccess: () => {
      setConfirmState((s) => ({ ...s, visible: false }));
      queryClient.invalidateQueries({ queryKey: ["admin", "employees"] });
    },
    onError: onMutationError,
  });
  const unblockEmployeeMutation = useMutation({
    mutationFn: (id: string) => unblockEmployee(id),
    onSuccess: () => {
      setConfirmState((s) => ({ ...s, visible: false }));
      queryClient.invalidateQueries({ queryKey: ["admin", "employees"] });
    },
    onError: onMutationError,
  });

  const createCustomerMutation = useMutation({
    mutationFn: createAdminCustomer,
    onSuccess: (data) => {
      setCustomerModal(null);
      setCustomerForm({ email: "", first_name: "", last_name: "", phone: "" });
      setCustomerPhoneDial(DEFAULT_COUNTRY.dialCode);
      setCustomerPhoneNational("");
      queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
      const temp = data && typeof data === "object" && "temporary_password" in data ? String((data as { temporary_password?: string }).temporary_password ?? "") : "";
      if (temp) {
        setInfoDialog({
          title: t("admin.user_created_title", { defaultValue: "Customer created" }),
          message:
            t("admin.temporary_password_lead", {
              defaultValue: "Share this one-time password so they can sign in. They should change it after login.",
            }) + `\n\n${temp}`,
        });
      }
    },
    onError: onMutationError,
  });
  const updateCustomerMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, string> }) => updateAdminCustomer(id, payload),
    onSuccess: (_data, variables) => {
      const id = variables.id;
      setCustomerModal(null);
      setEditingCustomerId(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "customer", id] });
    },
    onError: onMutationError,
  });
  const deleteCustomerMutation = useMutation({
    mutationFn: deleteAdminCustomer,
    onSuccess: (_void, deletedId) => {
      const sid = String(deletedId);
      setDeleteCustomerId(null);
      queryClient.removeQueries({ queryKey: ["admin", "customer", sid] });
      queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
      if (editingCustomerIdRef.current === sid) {
        setCustomerModal(null);
        setEditingCustomerId(null);
      }
    },
    onError: onMutationError,
  });
  const createEmployeeMutation = useMutation({
    mutationFn: createAdminEmployee,
    onSuccess: (data) => {
      setEmployeeModal(null);
      setEditingEmployeeId(null);
      setEmployeeForm({ email: "", first_name: "", last_name: "", phone: "", password: "", role: "receptionist" });
      setEmployeePhoneDial(DEFAULT_COUNTRY.dialCode);
      setEmployeePhoneNational("");
      queryClient.invalidateQueries({ queryKey: ["admin", "employees"] });
      const temp = data && typeof data === "object" && "temporary_password" in data ? String((data as { temporary_password?: string }).temporary_password ?? "") : "";
      if (temp) {
        setInfoDialog({
          title: t("admin.employee_created_title", { defaultValue: "Employee created" }),
          message:
            t("admin.temporary_password_lead", {
              defaultValue: "Share this one-time password so they can sign in. They should change it after login.",
            }) + `\n\n${temp}`,
        });
      }
    },
    onError: onMutationError,
  });
  const updateEmployeeMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, string> }) => updateAdminEmployee(id, payload),
    onSuccess: (_data, variables) => {
      const id = variables.id;
      setEmployeeModal(null);
      setEditingEmployeeId(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "employees"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "employee", id] });
    },
    onError: onMutationError,
  });
  const deleteEmployeeMutation = useMutation({
    mutationFn: deleteAdminEmployee,
    onSuccess: (_void, deletedId) => {
      const sid = String(deletedId);
      setDeleteEmployeeId(null);
      queryClient.removeQueries({ queryKey: ["admin", "employee", sid] });
      queryClient.invalidateQueries({ queryKey: ["admin", "employees"] });
      if (editingEmployeeIdRef.current === sid) {
        setEmployeeModal(null);
        setEditingEmployeeId(null);
      }
    },
    onError: onMutationError,
  });

  const customers = data?.results ?? [];
  const employees = employeesData?.results ?? [];

  const displayedCustomers = useMemo(
    () => customers.filter((row: Record<string, unknown>) => rowMatchesQuickFilter(row, tableQuickFilterCustomers)),
    [customers, tableQuickFilterCustomers]
  );
  const displayedEmployees = useMemo(
    () => employees.filter((row: Record<string, unknown>) => rowMatchesQuickFilter(row, tableQuickFilterEmployees)),
    [employees, tableQuickFilterEmployees]
  );

  const orderedCustomerCols = useMemo(() => {
    const set = new Set(customerColIds);
    return CUSTOMER_COL_ORDER.filter((id) => set.has(id));
  }, [customerColIds]);

  const orderedEmployeeCols = useMemo(() => {
    const set = new Set(employeeColIds);
    return EMPLOYEE_COL_ORDER.filter((id) => set.has(id));
  }, [employeeColIds]);

  const customerTableMinWidth = useMemo(() => {
    let w = orderedCustomerCols.reduce((acc, id) => acc + (COL_WIDTH[id] ?? 120), 0);
    w += COL_WIDTH.actions;
    return Math.max(640, w);
  }, [orderedCustomerCols]);

  const employeeTableMinWidth = useMemo(() => {
    let w = orderedEmployeeCols.reduce((acc, id) => acc + (COL_WIDTH[id] ?? 120), 0);
    w += COL_WIDTH.actions;
    return Math.max(560, w);
  }, [orderedEmployeeCols]);

  /** Wide viewports: stretch columns to fill screen; narrow: horizontal scroll + fixed min width. */
  const sectionPadX = spacing[4] * 2;
  const availableListWidth = Math.max(280, width - sectionPadX);
  const fluidCustomerTable = !compactUserList && availableListWidth >= customerTableMinWidth;
  const fluidEmployeeTable = !compactUserList && availableListWidth >= employeeTableMinWidth;

  const setCustomerColsSafe = useCallback((ids: string[]) => {
    const next = ids.filter((id) => CUSTOMER_TABLE_DATA_COLUMNS.some((c) => c.id === id));
    if (next.length === 0) return;
    setCustomerColIds(next);
    void saveUserTableColumnIds("customers", next);
  }, []);

  const setEmployeeColsSafe = useCallback((ids: string[]) => {
    const next = ids.filter((id) => EMPLOYEE_TABLE_DATA_COLUMNS.some((c) => c.id === id));
    if (next.length === 0) return;
    setEmployeeColIds(next);
    void saveUserTableColumnIds("employees", next);
  }, []);
  const totalCustomers = data?.count ?? 0;
  const totalEmployees = employeesData?.count ?? 0;
  const customerTotalPages = Math.max(1, Math.ceil(totalCustomers / PAGE_SIZE));
  const employeeTotalPages = Math.max(1, Math.ceil(totalEmployees / PAGE_SIZE));
  const customerFrom = totalCustomers === 0 ? 0 : (customersPage - 1) * PAGE_SIZE + 1;
  const customerTo = Math.min(customersPage * PAGE_SIZE, totalCustomers);
  const employeeFrom = totalEmployees === 0 ? 0 : (employeesPage - 1) * PAGE_SIZE + 1;
  const employeeTo = Math.min(employeesPage * PAGE_SIZE, totalEmployees);

  const handleBlockPress = (id: string, isActive: boolean, scope: "customer" | "employee") => {
    setConfirmState({ visible: true, id, isActive, scope });
  };

  const cycleCustomerSort = useCallback((field: string) => {
    setCustomerOrdering((prev) => {
      if (prev === field) return `-${field}`;
      if (prev === `-${field}`) return undefined;
      return field;
    });
  }, []);

  const cycleEmployeeSort = useCallback((field: string) => {
    setEmployeeOrdering((prev) => {
      if (prev === field) return `-${field}`;
      if (prev === `-${field}`) return undefined;
      return field;
    });
  }, []);

  const onConfirmBlock = () => {
    if (confirmState.scope === "employee") {
      if (confirmState.isActive) blockEmployeeMutation.mutate(confirmState.id);
      else unblockEmployeeMutation.mutate(confirmState.id);
      return;
    }
    if (confirmState.isActive) blockMutation.mutate(confirmState.id);
    else unblockMutation.mutate(confirmState.id);
  };

  const openViewCustomer = (item: { id?: number; uuid?: string; email?: string; first_name?: string; last_name?: string; phone?: string }) => {
    setEmployeeModal(null);
    setEditingEmployeeId(null);
    setEditingCustomerId(String(item.id ?? item.uuid));
    const ph = item.phone ?? "";
    const sp = splitE164ForDisplay(ph);
    setCustomerPhoneDial(sp.dial);
    setCustomerPhoneNational(sp.national);
    setCustomerForm({
      email: item.email ?? "",
      first_name: item.first_name ?? "",
      last_name: item.last_name ?? "",
      phone: ph,
    });
    setCustomerModal("view");
  };
  const openEditCustomer = (item: { id?: number; uuid?: string; email?: string; first_name?: string; last_name?: string; phone?: string }) => {
    setEmployeeModal(null);
    setEditingEmployeeId(null);
    setEditingCustomerId(String(item.id ?? item.uuid));
    const ph = item.phone ?? "";
    const sp = splitE164ForDisplay(ph);
    setCustomerPhoneDial(sp.dial);
    setCustomerPhoneNational(sp.national);
    setCustomerForm({
      email: item.email ?? "",
      first_name: item.first_name ?? "",
      last_name: item.last_name ?? "",
      phone: ph,
    });
    setCustomerModal("edit");
  };
  const openAddCustomer = () => {
    setEmployeeModal(null);
    setEditingEmployeeId(null);
    setEditingCustomerId(null);
    setCustomerForm({ email: "", first_name: "", last_name: "", phone: "" });
    setCustomerPhoneDial(DEFAULT_COUNTRY.dialCode);
    setCustomerPhoneNational("");
    setCustomerModal("add");
  };
  const saveCustomer = () => {
    const phoneCombined = buildFullPhone(customerPhoneDial, customerPhoneNational);
    const payload = { ...customerForm, phone: phoneCombined };
    if (customerModal === "add") {
      if (!customerForm.email?.trim()) return;
      createCustomerMutation.mutate(payload);
    } else if (customerModal === "edit" && editingCustomerId) {
      updateCustomerMutation.mutate({ id: editingCustomerId, payload });
    }
  };
  const openAddEmployee = () => {
    setCustomerModal(null);
    setEditingCustomerId(null);
    setEditingEmployeeId(null);
    setEmployeeForm({ email: "", first_name: "", last_name: "", phone: "", password: "", role: "receptionist" });
    setEmployeePhoneDial(DEFAULT_COUNTRY.dialCode);
    setEmployeePhoneNational("");
    setEmployeeModal("add");
  };

  const openViewEmployee = (item: { id?: number; uuid?: string; email?: string; first_name?: string; last_name?: string; phone?: string; role?: string }) => {
    setCustomerModal(null);
    setEditingCustomerId(null);
    setEditingEmployeeId(String(item.id ?? item.uuid));
    const ph = item.phone ?? "";
    const sp = splitE164ForDisplay(ph);
    setEmployeePhoneDial(sp.dial);
    setEmployeePhoneNational(sp.national);
    setEmployeeForm({
      email: item.email ?? "",
      first_name: item.first_name ?? "",
      last_name: item.last_name ?? "",
      phone: ph,
      password: "",
      role: (item.role as string) || "receptionist",
    });
    setEmployeeModal("view");
  };

  const openEditEmployee = (item: { id?: number; uuid?: string; email?: string; first_name?: string; last_name?: string; phone?: string; role?: string }) => {
    setCustomerModal(null);
    setEditingCustomerId(null);
    setEditingEmployeeId(String(item.id ?? item.uuid));
    const ph = item.phone ?? "";
    const sp = splitE164ForDisplay(ph);
    setEmployeePhoneDial(sp.dial);
    setEmployeePhoneNational(sp.national);
    setEmployeeForm({
      email: item.email ?? "",
      first_name: item.first_name ?? "",
      last_name: item.last_name ?? "",
      phone: ph,
      password: "",
      role: (item.role as string) || "receptionist",
    });
    setEmployeeModal("edit");
  };

  useEffect(() => {
    if (!customerDetail || !editingCustomerId) return;
    if (customerModal !== "view" && customerModal !== "edit") return;
    const detailId = String((customerDetail as { id?: unknown; pk?: unknown }).id ?? (customerDetail as { pk?: unknown }).pk ?? "");
    if (detailId && detailId !== String(editingCustomerId)) return;
    const ph = customerDetail.phone ?? "";
    const sp = splitE164ForDisplay(ph);
    setCustomerPhoneDial(sp.dial);
    setCustomerPhoneNational(sp.national);
    setCustomerForm((prev) => ({
      ...prev,
      email: customerDetail.email ?? prev.email,
      first_name: customerDetail.first_name ?? prev.first_name,
      last_name: customerDetail.last_name ?? prev.last_name,
      phone: ph || prev.phone,
    }));
  }, [customerDetail, customerModal, editingCustomerId]);

  useEffect(() => {
    if (!employeeDetail || !editingEmployeeId) return;
    if (employeeModal !== "view" && employeeModal !== "edit") return;
    const detailId = String((employeeDetail as { id?: unknown; pk?: unknown }).id ?? (employeeDetail as { pk?: unknown }).pk ?? "");
    if (detailId && detailId !== String(editingEmployeeId)) return;
    const ph = employeeDetail.phone ?? "";
    const sp = splitE164ForDisplay(ph);
    setEmployeePhoneDial(sp.dial);
    setEmployeePhoneNational(sp.national);
    setEmployeeForm((prev) => ({
      ...prev,
      email: employeeDetail.email ?? prev.email,
      first_name: employeeDetail.first_name ?? prev.first_name,
      last_name: employeeDetail.last_name ?? prev.last_name,
      phone: ph || prev.phone,
      role: (employeeDetail.role as string) || prev.role,
    }));
  }, [employeeDetail, employeeModal, editingEmployeeId]);

  const saveEmployee = () => {
    if (!employeeForm.email?.trim()) return;
    const phoneCombined = buildFullPhone(employeePhoneDial, employeePhoneNational);
    if (employeeModal === "add") {
      const payload = { ...employeeForm, phone: phoneCombined };
      if (!payload.password?.trim()) {
        const { password: _password, ...rest } = payload;
        createEmployeeMutation.mutate(rest);
      } else {
        createEmployeeMutation.mutate(payload);
      }
      return;
    }
    if (employeeModal === "edit" && editingEmployeeId) {
      const payload: Record<string, string> = {
        email: employeeForm.email.trim(),
        first_name: employeeForm.first_name,
        last_name: employeeForm.last_name,
        phone: phoneCombined,
        role: employeeForm.role,
      };
      if (employeeForm.password?.trim()) payload.password = employeeForm.password.trim();
      updateEmployeeMutation.mutate({ id: editingEmployeeId, payload });
    }
  };

  const subTabs: { key: SubTab; label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; hint: string }[] = [
    { key: "customers", label: t("admin.customers"), icon: "account-multiple-outline", hint: t("admin.users_tab_customers_hint", { defaultValue: "Guest accounts & bookings" }) },
    { key: "employees", label: t("admin.employees"), icon: "badge-account-horizontal-outline", hint: t("admin.users_tab_employees_hint", { defaultValue: "Staff and operational logins" }) },
    { key: "roles", label: t("admin.roles"), icon: "shield-key-outline", hint: t("admin.users_tab_roles_hint", { defaultValue: "Role distribution overview" }) },
  ];

  const renderPagination = (
    page: number,
    totalPages: number,
    total: number,
    from: number,
    to: number,
    hasPrev: boolean,
    hasNext: boolean,
    setPage: (n: number | ((p: number) => number)) => void
  ) => (
    <View style={[styles.paginationBar, { flexDirection: rowDir }]}>
      <Text style={styles.paginationMeta}>
        {t("admin.users_pagination_range", { defaultValue: "{{from}}–{{to}} of {{total}}" })
          .replace("{{from}}", String(from))
          .replace("{{to}}", String(to))
          .replace("{{total}}", String(total))}{" "}
        · {t("admin.users_page_label", { defaultValue: "Page" })} {page}/{totalPages}
      </Text>
      <View style={[styles.paginationBtns, { flexDirection: rowDir }]}>
        <Button title="«" variant="outline" size="sm" onPress={() => setPage(1)} disabled={page <= 1} style={styles.pageArrowBtn} />
        <Button
          title={t("common.previous", { defaultValue: "Prev" })}
          variant="outline"
          size="sm"
          onPress={() => setPage((p) => Math.max(1, p - 1))}
          disabled={!hasPrev}
        />
        <Button
          title={t("common.next", { defaultValue: "Next" })}
          variant="outline"
          size="sm"
          onPress={() => setPage((p) => p + 1)}
          disabled={!hasNext}
        />
        <Button title="»" variant="outline" size="sm" onPress={() => setPage(totalPages)} disabled={page >= totalPages} style={styles.pageArrowBtn} />
      </View>
    </View>
  );

  const filterChips = (
    types: { id: number; type: string }[],
    selectedId: number | undefined,
    setSelected: (id: number | undefined) => void,
    setPage: (n: number) => void
  ) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeChipScroll}>
      <Pressable
        onPress={() => {
          setSelected(undefined);
          setPage(1);
        }}
        style={[styles.typeChip, selectedId == null && styles.typeChipActive]}
      >
        <MaterialCommunityIcons name="filter-variant" size={16} color={selectedId == null ? colors.white : colors.primary} />
        <Text style={[styles.typeChipLabel, selectedId == null && styles.typeChipLabelActive]}>{t("reservations.filter_all")}</Text>
      </Pressable>
      {types.map((ut) => (
        <Pressable
          key={`ut-${ut.id}`}
          onPress={() => {
            setSelected(ut.id);
            setPage(1);
          }}
          style={[styles.typeChip, selectedId === ut.id && styles.typeChipActive]}
        >
          <Text style={[styles.typeChipLabel, selectedId === ut.id && styles.typeChipLabelActive]} numberOfLines={1}>
            {ut.type}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );

  return (
    <View style={adminStyles.screen}>
      <ScrollView
        ref={listScrollRef}
        style={styles.mainScroll}
        contentContainerStyle={styles.mainScrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          subTab === "customers" ? (
            <RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} colors={[colors.primary]} />
          ) : subTab === "employees" ? (
            <RefreshControl refreshing={employeesRefetching} onRefresh={() => refetchEmployees()} colors={[colors.primary]} />
          ) : undefined
        }
      >
        <View style={[styles.hero, { paddingHorizontal: screenPadX }]}>
          <View style={[styles.heroTop, { flexDirection: rowDir }]}>
            <View style={styles.heroTitles}>
              <Text style={styles.heroKicker}>{t("admin.users", { defaultValue: "Users" })}</Text>
              <Text style={styles.heroTitle}>{t("admin.users_management_title", { defaultValue: "User management" })}</Text>
              <Text style={styles.heroSubtitle}>
                <Text style={styles.heroSubtitleEm}>{t("admin.users_management_lead", { defaultValue: "One place" })}</Text>
                {` — ${t("admin.users_management_sub", { defaultValue: "Customers, team members, and role insights." })}`}
              </Text>
            </View>
            <View style={[styles.heroBadge, { flexDirection: rowDir }]}>
              <MaterialCommunityIcons name="account-supervisor-circle-outline" size={22} color={colors.primary} />
              <Text style={styles.heroBadgeText}>
                {subTab === "customers" && totalCustomers}
                {subTab === "employees" && totalEmployees}
                {subTab === "roles" && ROLE_META.reduce((a, r) => a + (Number(roleCounts[r.key]) || 0), 0)}
              </Text>
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subTabScroll}>
            {subTabs.map((st) => {
              const active = subTab === st.key;
              return (
                <Pressable
                  key={st.key}
                  onPress={() => setSubTab(st.key)}
                  style={[styles.subTabChip, active && styles.subTabChipActive]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <MaterialCommunityIcons name={st.icon} size={20} color={active ? colors.white : colors.primary} />
                  <View style={styles.subTabTextCol}>
                    <Text style={[styles.subTabLabel, active && styles.subTabLabelActive]} numberOfLines={1}>
                      {st.label}
                    </Text>
                    <Text style={[styles.subTabHint, active && styles.subTabHintActive]} numberOfLines={2}>
                      {st.hint}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
          {(subTab === "customers" || subTab === "employees") && (
            <View style={styles.heroFilters}>
              <Text style={styles.heroFiltersLabel}>{t("admin.users_filter_by_type", { defaultValue: "Type" })}</Text>
              {subTab === "customers"
                ? filterChips(customerTypeChips, customerUserTypeId, setCustomerUserTypeId, setCustomersPage)
                : filterChips(employeeTypeChips, employeeUserTypeId, setEmployeeUserTypeId, setEmployeesPage)}
            </View>
          )}
        </View>

        {subTab === "customers" && (
          <View style={[styles.section, { paddingHorizontal: screenPadX }]}>
            <View style={[styles.toolbarCard, isNarrow && styles.toolbarCardStack]}>
              <View style={[styles.toolbarRow, { flexDirection: isNarrow ? "column" : rowDir }, isNarrow && styles.toolbarRowNarrow]}>
                <View style={[styles.searchGrow, isNarrow && styles.searchGrowStretch]}>
                  <SearchBar
                    value={searchInput}
                    onChangeText={setSearchInput}
                    placeholder={t("admin.users_search_customers", { defaultValue: "Search customers by name, email, phone…" })}
                  />
                </View>
                <Button
                  title={t("admin.add_customer", { defaultValue: "Add customer" })}
                  onPress={openAddCustomer}
                  size="sm"
                  style={[styles.toolbarBtn, isNarrow && styles.toolbarBtnBlock]}
                />
              </View>
              <View style={[styles.dateRangeRow, { flexDirection: rowDir }]}>
                <MaterialCommunityIcons name="calendar-range" size={18} color={colors.gray500} />
                <Text style={styles.dateRangeLabel}>{t("admin.users_joined_from", { defaultValue: "Joined from" })}</Text>
                <TextInput
                  value={customerJoinedFrom}
                  onChangeText={setCustomerJoinedFrom}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.gray400}
                  style={styles.dateInput}
                />
                <Text style={styles.dateRangeLabel}>{t("admin.users_joined_to", { defaultValue: "to" })}</Text>
                <TextInput
                  value={customerJoinedTo}
                  onChangeText={setCustomerJoinedTo}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.gray400}
                  style={styles.dateInput}
                />
              </View>
              <View style={[styles.tableToolbarRow, { flexDirection: rowDir }]}>
                <View style={[styles.inlineSearchBox, { flexDirection: rowDir }]}>
                  <MaterialCommunityIcons name="table-search" size={18} color={colors.gray500} />
                  <TextInput
                    value={tableQuickFilterCustomers}
                    onChangeText={setTableQuickFilterCustomers}
                    placeholder={t("admin.users_table_filter_placeholder", { defaultValue: "Filter loaded rows…" })}
                    placeholderTextColor={colors.gray500}
                    style={styles.inlineSearchInput}
                  />
                  {tableQuickFilterCustomers.length > 0 ? (
                    <Pressable onPress={() => setTableQuickFilterCustomers("")} hitSlop={8}>
                      <MaterialCommunityIcons name="close-circle" size={18} color={colors.gray400} />
                    </Pressable>
                  ) : null}
                </View>
                <Pressable onPress={() => setColumnPicker("customers")} style={({ pressed }) => [styles.columnsBtn, pressed && styles.columnsBtnPressed]}>
                  <MaterialCommunityIcons name="view-column-outline" size={18} color={colors.primary} />
                  <Text style={styles.columnsBtnText}>{t("admin.users_columns", { defaultValue: "Columns" })}</Text>
                </Pressable>
              </View>
            </View>

            {isLoading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            ) : (
              <>
                {compactUserList ? (
                  <View style={styles.cardList}>
                    {customers.length === 0 ? (
                      <View style={styles.tableEmpty}>
                        <MaterialCommunityIcons name="account-search-outline" size={40} color={colors.gray300} />
                        <Text style={styles.tableEmptyText}>{t("admin.users_empty_customers", { defaultValue: "No customers match your filters." })}</Text>
                      </View>
                    ) : displayedCustomers.length === 0 ? (
                      <View style={styles.tableEmpty}>
                        <MaterialCommunityIcons name="filter-remove-outline" size={40} color={colors.gray300} />
                        <Text style={styles.tableEmptyText}>{t("admin.users_table_filter_empty", { defaultValue: "No rows match the table filter." })}</Text>
                      </View>
                    ) : (
                      displayedCustomers.map((item: Record<string, unknown>) => {
                        const id = String(item.id ?? item.uuid ?? item.email);
                        const name = [item.first_name, item.last_name].filter(Boolean).join(" ") || String(item.email ?? "—");
                        const active = item.is_active !== false;
                        return (
                          <AdminUserRowCard
                            key={`cust-card-${id}`}
                            rowDir={rowDir}
                            name={name}
                            email={String(item.email ?? "—")}
                            typeLabel={String((item.user_type as { type?: string } | undefined)?.type ?? item.role ?? "—")}
                            phone={String(item.phone ?? "—")}
                            joined={formatJoinedCell(item.date_joined ?? item.created_at)}
                            isActive={active}
                            onView={() => openViewCustomer(item as never)}
                            onEdit={() => openEditCustomer(item as never)}
                            onDelete={() => setDeleteCustomerId(id)}
                            onToggleBlock={() => handleBlockPress(id, active, "customer")}
                          />
                        );
                      })
                    )}
                  </View>
                ) : (
                  <View style={styles.tableShell}>
                    {!fluidCustomerTable && showTableHScrollIndicator ? (
                      <Text style={styles.tableScrollHint}>{t("admin.users_table_scroll_hint", { defaultValue: "Scroll horizontally to see all columns." })}</Text>
                    ) : null}
                    {fluidCustomerTable ? (
                      <View style={styles.tableFluidOuter}>
                        <View style={[styles.thead, { flexDirection: rowDir, width: "100%" }]}>
                          {orderedCustomerCols.map((cid) => {
                            const def = CUSTOMER_TABLE_DATA_COLUMNS.find((c) => c.id === cid);
                            if (!def) return null;
                            const sf = USER_TABLE_SORT_FIELD[cid];
                            return (
                              <ThCell
                                key={cid}
                                colId={cid}
                                label={def.label}
                                width={COL_WIDTH[cid] ?? 120}
                                fluid
                                focused={focusedTh === `c-${cid}`}
                                onFocusCol={(id) => setFocusedTh(id ? `c-${id}` : null)}
                                sortable={!!sf}
                                sortField={sf}
                                activeOrdering={customerOrdering}
                                onSortPress={sf ? () => cycleCustomerSort(sf) : undefined}
                              />
                            );
                          })}
                          <ThCell
                            colId="actions"
                            label={t("admin.col_actions", { defaultValue: "Actions" })}
                            width={COL_WIDTH.actions}
                            focused={focusedTh === "c-actions"}
                            onFocusCol={(id) => setFocusedTh(id ? `c-${id}` : null)}
                          />
                        </View>
                        <ScrollView style={styles.tableBody} nestedScrollEnabled showsVerticalScrollIndicator>
                          {customers.length === 0 ? (
                            <View style={styles.tableEmpty}>
                              <MaterialCommunityIcons name="account-search-outline" size={40} color={colors.gray300} />
                              <Text style={styles.tableEmptyText}>{t("admin.users_empty_customers", { defaultValue: "No customers match your filters." })}</Text>
                            </View>
                          ) : displayedCustomers.length === 0 ? (
                            <View style={styles.tableEmpty}>
                              <MaterialCommunityIcons name="filter-remove-outline" size={40} color={colors.gray300} />
                              <Text style={styles.tableEmptyText}>{t("admin.users_table_filter_empty", { defaultValue: "No rows match the table filter." })}</Text>
                            </View>
                          ) : (
                            displayedCustomers.map((item: Record<string, unknown>, index: number) => {
                              const id = String(item.id ?? item.uuid ?? item.email);
                              const name = [item.first_name, item.last_name].filter(Boolean).join(" ") || String(item.email ?? "—");
                              const active = item.is_active !== false;
                              return (
                                <View
                                  key={`cust-${id}`}
                                  style={[styles.tr, styles.trFluid, index % 2 === 1 && styles.trAlt, { flexDirection: rowDir, width: "100%" }]}
                                >
                                  {orderedCustomerCols.map((cid) => {
                                    const w = COL_WIDTH[cid] ?? 120;
                                    if (cid === "name")
                                      return (
                                        <TableDataCell key={cid} colId={cid} fluid width={w}>
                                          <Text style={styles.td} numberOfLines={2}>
                                            {name}
                                          </Text>
                                        </TableDataCell>
                                      );
                                    if (cid === "email")
                                      return (
                                        <TableDataCell key={cid} colId={cid} fluid width={w}>
                                          <Text style={[styles.tdMuted, styles.tdEmail]} numberOfLines={2} ellipsizeMode="tail">
                                            {String(item.email ?? "—")}
                                          </Text>
                                        </TableDataCell>
                                      );
                                    if (cid === "type")
                                      return (
                                        <TableDataCell key={cid} colId={cid} fluid width={w}>
                                          <Text style={styles.tdMuted} numberOfLines={2}>
                                            {String((item.user_type as { type?: string } | undefined)?.type ?? item.role ?? "—")}
                                          </Text>
                                        </TableDataCell>
                                      );
                                    if (cid === "phone")
                                      return (
                                        <TableDataCell key={cid} colId={cid} fluid width={w}>
                                          <Text style={styles.tdMuted} numberOfLines={1}>
                                            {String(item.phone ?? "—")}
                                          </Text>
                                        </TableDataCell>
                                      );
                                    if (cid === "joined")
                                      return (
                                        <TableDataCell key={cid} colId={cid} fluid width={w}>
                                          <Text style={styles.tdMuted} numberOfLines={1}>
                                            {formatJoinedCell(item.date_joined ?? item.created_at)}
                                          </Text>
                                        </TableDataCell>
                                      );
                                    if (cid === "status")
                                      return (
                                        <TableDataCell key={cid} colId={cid} fluid width={w}>
                                          <View style={styles.statusCell}>
                                            <View style={[styles.statusDot, { backgroundColor: active ? colors.success : colors.error }]} />
                                            <Text style={styles.tdSmall}>{active ? t("admin.active", { defaultValue: "Active" }) : t("admin.blocked", { defaultValue: "Blocked" })}</Text>
                                          </View>
                                        </TableDataCell>
                                      );
                                    return null;
                                  })}
                                  <View
                                    style={[
                                      styles.tdCell,
                                      { width: COL_WIDTH.actions, maxWidth: COL_WIDTH.actions, flexShrink: 0 },
                                      styles.actionsCell,
                                      { flexDirection: rowDir },
                                    ]}
                                  >
                                    <TableIconButton
                                      name="eye-outline"
                                      color={colors.primary}
                                      bg="#eff6ff"
                                      onPress={() => openViewCustomer(item as never)}
                                      label={t("common.view")}
                                    />
                                    <TableIconButton
                                      name="pencil-outline"
                                      color={colors.primaryDark}
                                      bg="#e0e7ff"
                                      onPress={() => openEditCustomer(item as never)}
                                      label={t("common.edit")}
                                    />
                                    <TableIconButton
                                      name="delete-outline"
                                      color={colors.error}
                                      bg="#fef2f2"
                                      onPress={() => setDeleteCustomerId(id)}
                                      label={t("common.delete")}
                                    />
                                    <Pressable
                                      onPress={() => handleBlockPress(id, active, "customer")}
                                      style={[styles.blockMini, active ? styles.blockMiniWarn : styles.blockMiniOk]}
                                    >
                                      <MaterialCommunityIcons name={active ? "lock-outline" : "lock-open-variant-outline"} size={16} color={active ? "#b45309" : colors.success} />
                                    </Pressable>
                                  </View>
                                </View>
                              );
                            })
                          )}
                        </ScrollView>
                      </View>
                    ) : (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={showTableHScrollIndicator}
                        nestedScrollEnabled
                        style={styles.tableHScroll}
                      >
                        <View style={[styles.tableMinWidth, { minWidth: customerTableMinWidth }]}>
                          <View style={[styles.thead, { flexDirection: rowDir }]}>
                            {orderedCustomerCols.map((cid) => {
                              const def = CUSTOMER_TABLE_DATA_COLUMNS.find((c) => c.id === cid);
                              if (!def) return null;
                              const sf = USER_TABLE_SORT_FIELD[cid];
                              return (
                                <ThCell
                                  key={cid}
                                  colId={cid}
                                  label={def.label}
                                  width={COL_WIDTH[cid] ?? 120}
                                  focused={focusedTh === `c-${cid}`}
                                  onFocusCol={(id) => setFocusedTh(id ? `c-${id}` : null)}
                                  sortable={!!sf}
                                  sortField={sf}
                                  activeOrdering={customerOrdering}
                                  onSortPress={sf ? () => cycleCustomerSort(sf) : undefined}
                                />
                              );
                            })}
                            <ThCell
                              colId="actions"
                              label={t("admin.col_actions", { defaultValue: "Actions" })}
                              width={COL_WIDTH.actions}
                              focused={focusedTh === "c-actions"}
                              onFocusCol={(id) => setFocusedTh(id ? `c-${id}` : null)}
                            />
                          </View>
                          <ScrollView style={styles.tableBody} nestedScrollEnabled showsVerticalScrollIndicator>
                            {customers.length === 0 ? (
                              <View style={styles.tableEmpty}>
                                <MaterialCommunityIcons name="account-search-outline" size={40} color={colors.gray300} />
                                <Text style={styles.tableEmptyText}>{t("admin.users_empty_customers", { defaultValue: "No customers match your filters." })}</Text>
                              </View>
                            ) : displayedCustomers.length === 0 ? (
                              <View style={styles.tableEmpty}>
                                <MaterialCommunityIcons name="filter-remove-outline" size={40} color={colors.gray300} />
                                <Text style={styles.tableEmptyText}>{t("admin.users_table_filter_empty", { defaultValue: "No rows match the table filter." })}</Text>
                              </View>
                            ) : (
                              displayedCustomers.map((item: Record<string, unknown>, index: number) => {
                                const id = String(item.id ?? item.uuid ?? item.email);
                                const name = [item.first_name, item.last_name].filter(Boolean).join(" ") || String(item.email ?? "—");
                                const active = item.is_active !== false;
                                return (
                                  <View key={`cust-${id}`} style={[styles.tr, index % 2 === 1 && styles.trAlt, { flexDirection: rowDir }]}>
                                    {orderedCustomerCols.map((cid) => {
                                      const w = COL_WIDTH[cid] ?? 120;
                                      if (cid === "name")
                                        return (
                                          <TableDataCell key={cid} width={w}>
                                            <Text style={styles.td} numberOfLines={2}>
                                              {name}
                                            </Text>
                                          </TableDataCell>
                                        );
                                      if (cid === "email")
                                        return (
                                          <TableDataCell key={cid} width={w}>
                                            <Text style={[styles.tdMuted, styles.tdEmail]} numberOfLines={2} ellipsizeMode="tail">
                                              {String(item.email ?? "—")}
                                            </Text>
                                          </TableDataCell>
                                        );
                                      if (cid === "type")
                                        return (
                                          <TableDataCell key={cid} width={w}>
                                            <Text style={styles.tdMuted} numberOfLines={2}>
                                              {String((item.user_type as { type?: string } | undefined)?.type ?? item.role ?? "—")}
                                            </Text>
                                          </TableDataCell>
                                        );
                                      if (cid === "phone")
                                        return (
                                          <TableDataCell key={cid} width={w}>
                                            <Text style={styles.tdMuted} numberOfLines={1}>
                                              {String(item.phone ?? "—")}
                                            </Text>
                                          </TableDataCell>
                                        );
                                      if (cid === "joined")
                                        return (
                                          <TableDataCell key={cid} width={w}>
                                            <Text style={styles.tdMuted} numberOfLines={1}>
                                              {formatJoinedCell(item.date_joined ?? item.created_at)}
                                            </Text>
                                          </TableDataCell>
                                        );
                                      if (cid === "status")
                                        return (
                                          <TableDataCell key={cid} width={w}>
                                            <View style={styles.statusCell}>
                                              <View style={[styles.statusDot, { backgroundColor: active ? colors.success : colors.error }]} />
                                              <Text style={styles.tdSmall}>{active ? t("admin.active", { defaultValue: "Active" }) : t("admin.blocked", { defaultValue: "Blocked" })}</Text>
                                            </View>
                                          </TableDataCell>
                                        );
                                      return null;
                                    })}
                                    <View style={[styles.tdCell, { width: COL_WIDTH.actions, maxWidth: COL_WIDTH.actions }, styles.actionsCell, { flexDirection: rowDir }]}>
                                      <TableIconButton
                                        name="eye-outline"
                                        color={colors.primary}
                                        bg="#eff6ff"
                                        onPress={() => openViewCustomer(item as never)}
                                        label={t("common.view")}
                                      />
                                      <TableIconButton
                                        name="pencil-outline"
                                        color={colors.primaryDark}
                                        bg="#e0e7ff"
                                        onPress={() => openEditCustomer(item as never)}
                                        label={t("common.edit")}
                                      />
                                      <TableIconButton
                                        name="delete-outline"
                                        color={colors.error}
                                        bg="#fef2f2"
                                        onPress={() => setDeleteCustomerId(id)}
                                        label={t("common.delete")}
                                      />
                                      <Pressable
                                        onPress={() => handleBlockPress(id, active, "customer")}
                                        style={[styles.blockMini, active ? styles.blockMiniWarn : styles.blockMiniOk]}
                                      >
                                        <MaterialCommunityIcons name={active ? "lock-outline" : "lock-open-variant-outline"} size={16} color={active ? "#b45309" : colors.success} />
                                      </Pressable>
                                    </View>
                                  </View>
                                );
                              })
                            )}
                          </ScrollView>
                        </View>
                      </ScrollView>
                    )}
                  </View>
                )}
                {totalCustomers > 0 &&
                  renderPagination(customersPage, customerTotalPages, totalCustomers, customerFrom, customerTo, !!data?.previous, !!data?.next, setCustomersPage)}
              </>
            )}
          </View>
        )}

        {subTab === "employees" && (
          <View style={[styles.section, { paddingHorizontal: screenPadX }]}>
            <View style={[styles.toolbarCard, isNarrow && styles.toolbarCardStack]}>
              <View style={[styles.toolbarRow, { flexDirection: isNarrow ? "column" : rowDir }, isNarrow && styles.toolbarRowNarrow]}>
                <View style={[styles.searchGrow, isNarrow && styles.searchGrowStretch]}>
                  <SearchBar
                    value={searchInput}
                    onChangeText={setSearchInput}
                    placeholder={t("admin.users_search_employees", { defaultValue: "Search team by name, email, phone…" })}
                  />
                </View>
                <Button
                  title={t("admin.add_employee", { defaultValue: "Add employee" })}
                  onPress={openAddEmployee}
                  size="sm"
                  style={[styles.toolbarBtn, isNarrow && styles.toolbarBtnBlock]}
                />
              </View>
              <View style={[styles.dateRangeRow, { flexDirection: rowDir }]}>
                <MaterialCommunityIcons name="calendar-range" size={18} color={colors.gray500} />
                <Text style={styles.dateRangeLabel}>{t("admin.users_joined_from", { defaultValue: "Joined from" })}</Text>
                <TextInput
                  value={employeeJoinedFrom}
                  onChangeText={setEmployeeJoinedFrom}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.gray400}
                  style={styles.dateInput}
                />
                <Text style={styles.dateRangeLabel}>{t("admin.users_joined_to", { defaultValue: "to" })}</Text>
                <TextInput
                  value={employeeJoinedTo}
                  onChangeText={setEmployeeJoinedTo}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.gray400}
                  style={styles.dateInput}
                />
              </View>
              <View style={[styles.tableToolbarRow, { flexDirection: rowDir }]}>
                <View style={[styles.inlineSearchBox, { flexDirection: rowDir }]}>
                  <MaterialCommunityIcons name="table-search" size={18} color={colors.gray500} />
                  <TextInput
                    value={tableQuickFilterEmployees}
                    onChangeText={setTableQuickFilterEmployees}
                    placeholder={t("admin.users_table_filter_placeholder", { defaultValue: "Filter loaded rows…" })}
                    placeholderTextColor={colors.gray500}
                    style={styles.inlineSearchInput}
                  />
                  {tableQuickFilterEmployees.length > 0 ? (
                    <Pressable onPress={() => setTableQuickFilterEmployees("")} hitSlop={8}>
                      <MaterialCommunityIcons name="close-circle" size={18} color={colors.gray400} />
                    </Pressable>
                  ) : null}
                </View>
                <Pressable onPress={() => setColumnPicker("employees")} style={({ pressed }) => [styles.columnsBtn, pressed && styles.columnsBtnPressed]}>
                  <MaterialCommunityIcons name="view-column-outline" size={18} color={colors.primary} />
                  <Text style={styles.columnsBtnText}>{t("admin.users_columns", { defaultValue: "Columns" })}</Text>
                </Pressable>
              </View>
            </View>

            {employeesLoading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            ) : (
              <>
                {compactUserList ? (
                  <View style={styles.cardList}>
                    {employees.length === 0 ? (
                      <View style={styles.tableEmpty}>
                        <MaterialCommunityIcons name="account-off-outline" size={40} color={colors.gray300} />
                        <Text style={styles.tableEmptyText}>{t("admin.users_empty_employees", { defaultValue: "No employees yet. Add one with the button above." })}</Text>
                      </View>
                    ) : displayedEmployees.length === 0 ? (
                      <View style={styles.tableEmpty}>
                        <MaterialCommunityIcons name="filter-remove-outline" size={40} color={colors.gray300} />
                        <Text style={styles.tableEmptyText}>{t("admin.users_table_filter_empty", { defaultValue: "No rows match the table filter." })}</Text>
                      </View>
                    ) : (
                      displayedEmployees.map((item: Record<string, unknown>) => {
                        const id = String(item.id ?? item.uuid ?? item.email);
                        const name = [item.first_name, item.last_name].filter(Boolean).join(" ") || String(item.email ?? "—");
                        const active = item.is_active !== false;
                        return (
                          <AdminUserRowCard
                            key={`emp-card-${id}`}
                            rowDir={rowDir}
                            name={name}
                            email={String(item.email ?? "—")}
                            typeLabel={String((item.user_type as { type?: string } | undefined)?.type ?? item.role ?? "—")}
                            phone={String(item.phone ?? "—")}
                            joined={formatJoinedCell(item.date_joined ?? item.created_at)}
                            isActive={active}
                            onView={() => openViewEmployee(item as never)}
                            onEdit={() => openEditEmployee(item as never)}
                            onDelete={() => setDeleteEmployeeId(id)}
                            onToggleBlock={() => handleBlockPress(id, active, "employee")}
                          />
                        );
                      })
                    )}
                  </View>
                ) : (
                  <View style={styles.tableShell}>
                    {!fluidEmployeeTable && showTableHScrollIndicator ? (
                      <Text style={styles.tableScrollHint}>{t("admin.users_table_scroll_hint", { defaultValue: "Scroll horizontally to see all columns." })}</Text>
                    ) : null}
                    {fluidEmployeeTable ? (
                      <View style={styles.tableFluidOuter}>
                        <View style={[styles.thead, { flexDirection: rowDir, width: "100%" }]}>
                          {orderedEmployeeCols.map((cid) => {
                            const def = EMPLOYEE_TABLE_DATA_COLUMNS.find((c) => c.id === cid);
                            if (!def) return null;
                            const sf = USER_TABLE_SORT_FIELD[cid];
                            return (
                              <ThCell
                                key={cid}
                                colId={cid}
                                label={def.label}
                                width={COL_WIDTH[cid] ?? 120}
                                fluid
                                focused={focusedTh === `e-${cid}`}
                                onFocusCol={(id) => setFocusedTh(id ? `e-${id}` : null)}
                                sortable={!!sf}
                                sortField={sf}
                                activeOrdering={employeeOrdering}
                                onSortPress={sf ? () => cycleEmployeeSort(sf) : undefined}
                              />
                            );
                          })}
                          <ThCell
                            colId="actions"
                            label={t("admin.col_actions", { defaultValue: "Actions" })}
                            width={COL_WIDTH.actions}
                            focused={focusedTh === "e-actions"}
                            onFocusCol={(id) => setFocusedTh(id ? `e-${id}` : null)}
                          />
                        </View>
                        <ScrollView style={styles.tableBody} nestedScrollEnabled showsVerticalScrollIndicator>
                          {employees.length === 0 ? (
                            <View style={styles.tableEmpty}>
                              <MaterialCommunityIcons name="account-off-outline" size={40} color={colors.gray300} />
                              <Text style={styles.tableEmptyText}>{t("admin.users_empty_employees", { defaultValue: "No employees yet. Add one with the button above." })}</Text>
                            </View>
                          ) : displayedEmployees.length === 0 ? (
                            <View style={styles.tableEmpty}>
                              <MaterialCommunityIcons name="filter-remove-outline" size={40} color={colors.gray300} />
                              <Text style={styles.tableEmptyText}>{t("admin.users_table_filter_empty", { defaultValue: "No rows match the table filter." })}</Text>
                            </View>
                          ) : (
                            displayedEmployees.map((item: Record<string, unknown>, index: number) => {
                              const id = String(item.id ?? item.uuid ?? item.email);
                              const name = [item.first_name, item.last_name].filter(Boolean).join(" ") || String(item.email ?? "—");
                              const active = item.is_active !== false;
                              return (
                                <View
                                  key={`emp-${id}`}
                                  style={[styles.tr, styles.trFluid, index % 2 === 1 && styles.trAlt, { flexDirection: rowDir, width: "100%" }]}
                                >
                                  {orderedEmployeeCols.map((cid) => {
                                    const w = COL_WIDTH[cid] ?? 120;
                                    if (cid === "name")
                                      return (
                                        <TableDataCell key={cid} colId={cid} fluid width={w}>
                                          <Text style={styles.td} numberOfLines={2}>
                                            {name}
                                          </Text>
                                        </TableDataCell>
                                      );
                                    if (cid === "email")
                                      return (
                                        <TableDataCell key={cid} colId={cid} fluid width={w}>
                                          <Text style={[styles.tdMuted, styles.tdEmail]} numberOfLines={2} ellipsizeMode="tail">
                                            {String(item.email ?? "—")}
                                          </Text>
                                        </TableDataCell>
                                      );
                                    if (cid === "type")
                                      return (
                                        <TableDataCell key={cid} colId={cid} fluid width={w}>
                                          <Text style={styles.tdMuted} numberOfLines={2}>
                                            {String((item.user_type as { type?: string } | undefined)?.type ?? item.role ?? "—")}
                                          </Text>
                                        </TableDataCell>
                                      );
                                    if (cid === "phone")
                                      return (
                                        <TableDataCell key={cid} colId={cid} fluid width={w}>
                                          <Text style={styles.tdMuted} numberOfLines={1}>
                                            {String(item.phone ?? "—")}
                                          </Text>
                                        </TableDataCell>
                                      );
                                    if (cid === "joined")
                                      return (
                                        <TableDataCell key={cid} colId={cid} fluid width={w}>
                                          <Text style={styles.tdMuted} numberOfLines={1}>
                                            {formatJoinedCell(item.date_joined ?? item.created_at)}
                                          </Text>
                                        </TableDataCell>
                                      );
                                    if (cid === "status")
                                      return (
                                        <TableDataCell key={cid} colId={cid} fluid width={w}>
                                          <View style={styles.statusCell}>
                                            <View style={[styles.statusDot, { backgroundColor: active ? colors.success : colors.error }]} />
                                            <Text style={styles.tdSmall}>{active ? t("admin.active", { defaultValue: "Active" }) : t("admin.blocked", { defaultValue: "Blocked" })}</Text>
                                          </View>
                                        </TableDataCell>
                                      );
                                    return null;
                                  })}
                                  <View
                                    style={[
                                      styles.tdCell,
                                      { width: COL_WIDTH.actions, maxWidth: COL_WIDTH.actions, flexShrink: 0 },
                                      styles.actionsCell,
                                      { flexDirection: rowDir },
                                    ]}
                                  >
                                    <TableIconButton
                                      name="eye-outline"
                                      color={colors.primary}
                                      bg="#eff6ff"
                                      onPress={() => openViewEmployee(item as never)}
                                      label={t("common.view")}
                                    />
                                    <TableIconButton
                                      name="pencil-outline"
                                      color={colors.primaryDark}
                                      bg="#e0e7ff"
                                      onPress={() => openEditEmployee(item as never)}
                                      label={t("common.edit")}
                                    />
                                    <TableIconButton
                                      name="delete-outline"
                                      color={colors.error}
                                      bg="#fef2f2"
                                      onPress={() => setDeleteEmployeeId(id)}
                                      label={t("common.delete")}
                                    />
                                    <Pressable
                                      onPress={() => handleBlockPress(id, active, "employee")}
                                      style={[styles.blockMini, active ? styles.blockMiniWarn : styles.blockMiniOk]}
                                    >
                                      <MaterialCommunityIcons name={active ? "lock-outline" : "lock-open-variant-outline"} size={16} color={active ? "#b45309" : colors.success} />
                                    </Pressable>
                                  </View>
                                </View>
                              );
                            })
                          )}
                        </ScrollView>
                      </View>
                    ) : (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={showTableHScrollIndicator}
                        nestedScrollEnabled
                        style={styles.tableHScroll}
                      >
                        <View style={[styles.tableMinWidth, { minWidth: employeeTableMinWidth }]}>
                          <View style={[styles.thead, { flexDirection: rowDir }]}>
                            {orderedEmployeeCols.map((cid) => {
                              const def = EMPLOYEE_TABLE_DATA_COLUMNS.find((c) => c.id === cid);
                              if (!def) return null;
                              const sf = USER_TABLE_SORT_FIELD[cid];
                              return (
                                <ThCell
                                  key={cid}
                                  colId={cid}
                                  label={def.label}
                                  width={COL_WIDTH[cid] ?? 120}
                                  focused={focusedTh === `e-${cid}`}
                                  onFocusCol={(id) => setFocusedTh(id ? `e-${id}` : null)}
                                  sortable={!!sf}
                                  sortField={sf}
                                  activeOrdering={employeeOrdering}
                                  onSortPress={sf ? () => cycleEmployeeSort(sf) : undefined}
                                />
                              );
                            })}
                            <ThCell
                              colId="actions"
                              label={t("admin.col_actions", { defaultValue: "Actions" })}
                              width={COL_WIDTH.actions}
                              focused={focusedTh === "e-actions"}
                              onFocusCol={(id) => setFocusedTh(id ? `e-${id}` : null)}
                            />
                          </View>
                          <ScrollView style={styles.tableBody} nestedScrollEnabled showsVerticalScrollIndicator>
                            {employees.length === 0 ? (
                              <View style={styles.tableEmpty}>
                                <MaterialCommunityIcons name="account-off-outline" size={40} color={colors.gray300} />
                                <Text style={styles.tableEmptyText}>{t("admin.users_empty_employees", { defaultValue: "No employees yet. Add one with the button above." })}</Text>
                              </View>
                            ) : displayedEmployees.length === 0 ? (
                              <View style={styles.tableEmpty}>
                                <MaterialCommunityIcons name="filter-remove-outline" size={40} color={colors.gray300} />
                                <Text style={styles.tableEmptyText}>{t("admin.users_table_filter_empty", { defaultValue: "No rows match the table filter." })}</Text>
                              </View>
                            ) : (
                              displayedEmployees.map((item: Record<string, unknown>, index: number) => {
                                const id = String(item.id ?? item.uuid ?? item.email);
                                const name = [item.first_name, item.last_name].filter(Boolean).join(" ") || String(item.email ?? "—");
                                const active = item.is_active !== false;
                                return (
                                  <View key={`emp-${id}`} style={[styles.tr, index % 2 === 1 && styles.trAlt, { flexDirection: rowDir }]}>
                                    {orderedEmployeeCols.map((cid) => {
                                      const w = COL_WIDTH[cid] ?? 120;
                                      if (cid === "name")
                                        return (
                                          <TableDataCell key={cid} width={w}>
                                            <Text style={styles.td} numberOfLines={2}>
                                              {name}
                                            </Text>
                                          </TableDataCell>
                                        );
                                      if (cid === "email")
                                        return (
                                          <TableDataCell key={cid} width={w}>
                                            <Text style={[styles.tdMuted, styles.tdEmail]} numberOfLines={2} ellipsizeMode="tail">
                                              {String(item.email ?? "—")}
                                            </Text>
                                          </TableDataCell>
                                        );
                                      if (cid === "type")
                                        return (
                                          <TableDataCell key={cid} width={w}>
                                            <Text style={styles.tdMuted} numberOfLines={2}>
                                              {String((item.user_type as { type?: string } | undefined)?.type ?? item.role ?? "—")}
                                            </Text>
                                          </TableDataCell>
                                        );
                                      if (cid === "phone")
                                        return (
                                          <TableDataCell key={cid} width={w}>
                                            <Text style={styles.tdMuted} numberOfLines={1}>
                                              {String(item.phone ?? "—")}
                                            </Text>
                                          </TableDataCell>
                                        );
                                      if (cid === "joined")
                                        return (
                                          <TableDataCell key={cid} width={w}>
                                            <Text style={styles.tdMuted} numberOfLines={1}>
                                              {formatJoinedCell(item.date_joined ?? item.created_at)}
                                            </Text>
                                          </TableDataCell>
                                        );
                                      if (cid === "status")
                                        return (
                                          <TableDataCell key={cid} width={w}>
                                            <View style={styles.statusCell}>
                                              <View style={[styles.statusDot, { backgroundColor: active ? colors.success : colors.error }]} />
                                              <Text style={styles.tdSmall}>{active ? t("admin.active", { defaultValue: "Active" }) : t("admin.blocked", { defaultValue: "Blocked" })}</Text>
                                            </View>
                                          </TableDataCell>
                                        );
                                      return null;
                                    })}
                                    <View style={[styles.tdCell, { width: COL_WIDTH.actions, maxWidth: COL_WIDTH.actions }, styles.actionsCell, { flexDirection: rowDir }]}>
                                      <TableIconButton
                                        name="eye-outline"
                                        color={colors.primary}
                                        bg="#eff6ff"
                                        onPress={() => openViewEmployee(item as never)}
                                        label={t("common.view")}
                                      />
                                      <TableIconButton
                                        name="pencil-outline"
                                        color={colors.primaryDark}
                                        bg="#e0e7ff"
                                        onPress={() => openEditEmployee(item as never)}
                                        label={t("common.edit")}
                                      />
                                      <TableIconButton
                                        name="delete-outline"
                                        color={colors.error}
                                        bg="#fef2f2"
                                        onPress={() => setDeleteEmployeeId(id)}
                                        label={t("common.delete")}
                                      />
                                      <Pressable
                                        onPress={() => handleBlockPress(id, active, "employee")}
                                        style={[styles.blockMini, active ? styles.blockMiniWarn : styles.blockMiniOk]}
                                      >
                                        <MaterialCommunityIcons name={active ? "lock-outline" : "lock-open-variant-outline"} size={16} color={active ? "#b45309" : colors.success} />
                                      </Pressable>
                                    </View>
                                  </View>
                                );
                              })
                            )}
                          </ScrollView>
                        </View>
                      </ScrollView>
                    )}
                  </View>
                )}
                {totalEmployees > 0 &&
                  renderPagination(
                    employeesPage,
                    employeeTotalPages,
                    totalEmployees,
                    employeeFrom,
                    employeeTo,
                    !!employeesData?.previous,
                    !!employeesData?.next,
                    setEmployeesPage
                  )}
              </>
            )}
          </View>
        )}

        {subTab === "roles" && (
          <View style={[styles.section, { paddingHorizontal: screenPadX }]}>
            <View style={styles.rolesHeroPanel}>
              <Text style={styles.rolesHeroEyebrow}>{t("admin.roles_eyebrow", { defaultValue: "Access model" })}</Text>
              <Text style={styles.rolesHeroTitle}>{t("admin.roles_bento_title", { defaultValue: "Roles & permissions" })}</Text>
              <Text style={styles.rolesHeroLead}>
                <Text style={styles.rolesHeroLeadEm}>{t("admin.roles_bento_lead", { defaultValue: "Designed clarity" })}</Text>
                {` — ${t("admin.roles_intro", { defaultValue: "Counts reflect users currently stored under each role key." })}`}
              </Text>
            </View>
            <View style={[styles.bentoGrid, { flexDirection: rowDir }]}>
              {ROLE_META.map((r, idx) => (
                <View
                  key={r.key}
                  style={[
                    styles.bentoCard,
                    idx === 0 ? styles.bentoCardFeatured : isWideBento ? styles.bentoCardHalf : styles.bentoCardFull,
                    { borderLeftColor: r.accent },
                  ]}
                >
                  <View style={[styles.bentoCardTop, { flexDirection: rowDir }]}>
                    <View style={[styles.bentoIconRing, { borderColor: r.accent + "55" }]}>
                      <MaterialCommunityIcons name={r.icon} size={28} color={r.accent} />
                    </View>
                    <View style={styles.bentoHeadText}>
                      <Text style={styles.bentoRoleName}>{r.label}</Text>
                      <Text style={styles.bentoScope}>{r.scope}</Text>
                    </View>
                  </View>
                  <View style={[styles.bentoStatRow, { flexDirection: rowDir }]}>
                    <Text style={styles.bentoStatLabel}>{t("admin.user_count", { defaultValue: "Users" })}</Text>
                    <Text style={[styles.bentoStatValue, { color: r.accent }]}>{roleCounts[r.key] ?? 0}</Text>
                  </View>
                </View>
              ))}
            </View>
            <View style={styles.rolesFootnote}>
              <MaterialCommunityIcons name="information-outline" size={18} color={colors.gray500} />
              <Text style={styles.rolesFootnoteText}>{t("admin.roles_hint")}</Text>
            </View>
          </View>
        )}
      </ScrollView>

      <ConfirmDialog
        visible={confirmState.visible}
        title={confirmState.isActive ? t("admin.block") : t("admin.unblock")}
        message={
          confirmState.scope === "employee"
            ? confirmState.isActive
              ? t("admin.confirm_block_employee", { defaultValue: "Block this team member? They will not be able to sign in." })
              : t("admin.confirm_unblock_employee", { defaultValue: "Restore access for this team member?" })
            : confirmState.isActive
              ? t("admin.confirm_block_customer", { defaultValue: "Block this customer? They will not be able to sign in." })
              : t("admin.confirm_unblock_customer", { defaultValue: "Restore access for this customer?" })
        }
        confirmLabel={confirmState.isActive ? t("admin.block") : t("admin.unblock")}
        cancelLabel={t("common.cancel")}
        onConfirm={onConfirmBlock}
        onCancel={() => setConfirmState((s) => ({ ...s, visible: false }))}
        variant={confirmState.isActive ? "danger" : "primary"}
      />
      <ConfirmDialog
        visible={!!deleteCustomerId}
        title={t("common.delete")}
        message={t("admin.confirm_delete_customer", { defaultValue: "Delete this customer permanently? This cannot be undone." })}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => deleteCustomerId && deleteCustomerMutation.mutate(deleteCustomerId)}
        onCancel={() => setDeleteCustomerId(null)}
        variant="danger"
      />
      <ConfirmDialog
        visible={!!deleteEmployeeId}
        title={t("common.delete")}
        message={t("admin.confirm_delete_employee", { defaultValue: "Remove this employee from the system?" })}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => deleteEmployeeId && deleteEmployeeMutation.mutate(deleteEmployeeId)}
        onCancel={() => setDeleteEmployeeId(null)}
        variant="danger"
      />

      <MessageDialog
        visible={!!errorDialog}
        variant="error"
        title={errorDialog?.title ?? ""}
        message={errorDialog?.message ?? ""}
        onDismiss={() => setErrorDialog(null)}
      />
      <MessageDialog
        visible={!!infoDialog}
        variant="success"
        title={infoDialog?.title ?? ""}
        message={infoDialog?.message ?? ""}
        onDismiss={() => setInfoDialog(null)}
      />

      <Modal visible={columnPicker !== null} animationType="fade" transparent onRequestClose={() => setColumnPicker(null)}>
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setColumnPicker(null)}
          {...(Platform.OS === "web" ? ({ accessibilityRole: "none" as const } as const) : {})}
        >
          <Pressable
            style={styles.columnPickerCard}
            onPress={(e) => e.stopPropagation()}
            {...(Platform.OS === "web" ? ({ accessibilityRole: "none" as const } as const) : {})}
          >
            <View style={[styles.columnPickerHeader, { flexDirection: rowDir }]}>
              <MaterialCommunityIcons name="tune-variant" size={24} color={colors.primary} />
              <Text style={styles.columnPickerTitle}>{t("admin.users_columns_title", { defaultValue: "Visible columns" })}</Text>
              <Pressable onPress={() => setColumnPicker(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("common.close")}>
                <MaterialCommunityIcons name="close" size={22} color={colors.gray600} />
              </Pressable>
            </View>
            <Text style={styles.columnPickerHint}>
              {t("admin.users_columns_hint", { defaultValue: "Changes apply immediately. The Actions column is always shown." })}
            </Text>
            {columnPicker === "customers" ? (
              <ReportColumnGrid
                columns={CUSTOMER_TABLE_DATA_COLUMNS}
                selectedIds={customerColIds}
                onSelectedIdsChange={setCustomerColsSafe}
                searchPlaceholder={t("reports.search_columns")}
                selectAllLabel={t("reports.select_all")}
                deselectAllLabel={t("reports.deselect_all")}
                selectedSummary={t("reports.columns_selected", { n: customerColIds.length, total: CUSTOMER_TABLE_DATA_COLUMNS.length })}
                noResultsLabel={t("reports.no_column_match")}
              />
            ) : columnPicker === "employees" ? (
              <ReportColumnGrid
                columns={EMPLOYEE_TABLE_DATA_COLUMNS}
                selectedIds={employeeColIds}
                onSelectedIdsChange={setEmployeeColsSafe}
                searchPlaceholder={t("reports.search_columns")}
                selectAllLabel={t("reports.select_all")}
                deselectAllLabel={t("reports.deselect_all")}
                selectedSummary={t("reports.columns_selected", { n: employeeColIds.length, total: EMPLOYEE_TABLE_DATA_COLUMNS.length })}
                noResultsLabel={t("reports.no_column_match")}
              />
            ) : null}
            <Button title={t("common.close")} variant="primary" onPress={() => setColumnPicker(null)} style={styles.columnPickerDone} />
          </Pressable>
        </Pressable>
      </Modal>

      <AdminPremiumFormModal
        visible={customerModal !== null}
        onClose={() => {
          setCustomerModal(null);
          setEditingCustomerId(null);
          setCustomerPhoneDial(DEFAULT_COUNTRY.dialCode);
          setCustomerPhoneNational("");
        }}
        accent="guest"
        icon={customerModal === "add" ? "account-plus-outline" : customerModal === "view" ? "eye-outline" : "account-edit-outline"}
        title={
          customerModal === "add"
            ? t("admin.add_customer")
            : customerModal === "view"
              ? t("common.view")
              : t("common.edit")
        }
        subtitle={
          customerModal === "add"
            ? t("admin.premium_modal_customer_add_sub", { defaultValue: "Invite a guest — clear fields, instant validation, calm layout." })
            : t("admin.premium_modal_customer_edit_sub", { defaultValue: "Profile details stay in sync with reservations." })
        }
        footer={
          <PremiumModalActions
            cancelLabel={t("common.cancel")}
            onCancel={() => {
              setCustomerModal(null);
              setEditingCustomerId(null);
              setCustomerPhoneDial(DEFAULT_COUNTRY.dialCode);
              setCustomerPhoneNational("");
            }}
            confirmLabel={t("common.save")}
            onConfirm={saveCustomer}
            confirmLoading={createCustomerMutation.isPending || updateCustomerMutation.isPending}
            hideConfirm={customerModal === "view"}
          />
        }
      >
        {(customerModal === "view" || customerModal === "edit") && (customerDetail?.user_type || customerDetail?.user_type_id) ? (
          <View style={styles.premiumMetaCard}>
            <MaterialCommunityIcons name="label-outline" size={18} color={colors.primary} />
            <Text style={styles.premiumMetaText}>
              {t("user_types.label")}: <Text style={styles.premiumMetaStrong}>{customerDetail.user_type?.type ?? "—"}</Text>
            </Text>
          </View>
        ) : null}
        <View style={styles.premiumFieldFullWidth}>
          <PremiumModalFieldShell>
            <Input
              containerClassName="mb-0"
              label={t("auth.email")}
              name="email"
              autoComplete="email"
              textContentType="emailAddress"
              value={customerForm.email}
              onChangeText={(v) => setCustomerForm((f) => ({ ...f, email: v }))}
              editable={customerModal !== "view"}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </PremiumModalFieldShell>
        </View>
        <View style={[styles.premiumTwoCol, isNarrow && styles.premiumTwoColStack]}>
          <PremiumModalFieldShell>
            <Input
              containerClassName="mb-0"
              label={t("auth.first_name")}
              name="given-name"
              autoComplete="given-name"
              textContentType="givenName"
              value={customerForm.first_name}
              onChangeText={(v) => setCustomerForm((f) => ({ ...f, first_name: v }))}
              editable={customerModal !== "view"}
            />
          </PremiumModalFieldShell>
          <PremiumModalFieldShell>
            <Input
              containerClassName="mb-0"
              label={t("auth.last_name")}
              name="family-name"
              autoComplete="family-name"
              textContentType="familyName"
              value={customerForm.last_name}
              onChangeText={(v) => setCustomerForm((f) => ({ ...f, last_name: v }))}
              editable={customerModal !== "view"}
            />
          </PremiumModalFieldShell>
        </View>
        <View style={styles.premiumFieldFullWidth}>
          <PremiumModalFieldShell>
            <PhoneInput
              label={t("auth.phone")}
              value={customerPhoneNational}
              dialCode={customerPhoneDial}
              onDialCodeChange={(code) => {
                setCustomerPhoneDial(code);
              }}
              onChangeText={(text) => setCustomerPhoneNational(text)}
              placeholder={t("auth.phone_placeholder", { defaultValue: "Mobile number" })}
              editable={customerModal !== "view"}
              accessibilityLabel={t("auth.phone")}
              containerStyle={{ marginBottom: 0 }}
            />
          </PremiumModalFieldShell>
        </View>
      </AdminPremiumFormModal>

      <AdminPremiumFormModal
        visible={employeeModal !== null}
        onClose={() => {
          setEmployeeModal(null);
          setEditingEmployeeId(null);
          setEmployeePhoneDial(DEFAULT_COUNTRY.dialCode);
          setEmployeePhoneNational("");
        }}
        accent="team"
        icon={employeeModal === "add" ? "badge-account-outline" : employeeModal === "view" ? "eye-outline" : "account-tie-outline"}
        title={
          employeeModal === "add"
            ? t("admin.add_employee")
            : employeeModal === "view"
              ? t("common.view")
              : t("common.edit")
        }
        subtitle={
          employeeModal === "add"
            ? t("admin.premium_modal_employee_add_sub", { defaultValue: "Operational access — pick a role, optional password auto-generates." })
            : t("admin.premium_modal_employee_edit_sub", { defaultValue: "Desk-ready identity for your property team." })
        }
        footer={
          <PremiumModalActions
            cancelLabel={t("common.cancel")}
            onCancel={() => {
              setEmployeeModal(null);
              setEditingEmployeeId(null);
              setEmployeePhoneDial(DEFAULT_COUNTRY.dialCode);
              setEmployeePhoneNational("");
            }}
            confirmLabel={t("common.save")}
            onConfirm={saveEmployee}
            confirmLoading={createEmployeeMutation.isPending || updateEmployeeMutation.isPending}
            hideConfirm={employeeModal === "view"}
          />
        }
      >
        {(employeeModal === "view" || employeeModal === "edit") && (employeeDetail?.user_type || employeeDetail?.user_type_id) ? (
          <View style={styles.premiumMetaCard}>
            <MaterialCommunityIcons name="shield-account-outline" size={18} color="#0d9488" />
            <Text style={styles.premiumMetaText}>
              {t("user_types.label")}: <Text style={styles.premiumMetaStrong}>{employeeDetail.user_type?.type ?? "—"}</Text>
            </Text>
          </View>
        ) : null}
        {employeeModal === "view" ? (
          <View style={[styles.premiumMetaCard, { borderColor: "rgba(13, 148, 136, 0.25)" }]}>
            <MaterialCommunityIcons name="key-variant" size={18} color="#0d9488" />
            <Text style={styles.premiumMetaText}>
              {t("admin.role", { defaultValue: "Role" })}:{" "}
              <Text style={styles.premiumMetaStrong}>{String(employeeDetail?.role ?? employeeForm.role ?? "—").replace(/_/g, " ")}</Text>
            </Text>
          </View>
        ) : null}
        <View style={styles.premiumFieldFullWidth}>
          <PremiumModalFieldShell>
            <Input
              containerClassName="mb-0"
              label={t("auth.email")}
              name="email"
              autoComplete="email"
              textContentType="emailAddress"
              value={employeeForm.email}
              onChangeText={(v) => setEmployeeForm((f) => ({ ...f, email: v }))}
              editable={employeeModal !== "view"}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </PremiumModalFieldShell>
        </View>
        <View style={[styles.premiumTwoCol, isNarrow && styles.premiumTwoColStack]}>
          <PremiumModalFieldShell>
            <Input
              containerClassName="mb-0"
              label={t("auth.first_name")}
              name="given-name"
              autoComplete="given-name"
              textContentType="givenName"
              value={employeeForm.first_name}
              onChangeText={(v) => setEmployeeForm((f) => ({ ...f, first_name: v }))}
              editable={employeeModal !== "view"}
            />
          </PremiumModalFieldShell>
          <PremiumModalFieldShell>
            <Input
              containerClassName="mb-0"
              label={t("auth.last_name")}
              name="family-name"
              autoComplete="family-name"
              textContentType="familyName"
              value={employeeForm.last_name}
              onChangeText={(v) => setEmployeeForm((f) => ({ ...f, last_name: v }))}
              editable={employeeModal !== "view"}
            />
          </PremiumModalFieldShell>
        </View>
        <View style={styles.premiumFieldFullWidth}>
          <PremiumModalFieldShell>
            <PhoneInput
              label={t("auth.phone")}
              value={employeePhoneNational}
              dialCode={employeePhoneDial}
              onDialCodeChange={(code) => setEmployeePhoneDial(code)}
              onChangeText={(text) => setEmployeePhoneNational(text)}
              placeholder={t("auth.phone_placeholder", { defaultValue: "Mobile number" })}
              editable={employeeModal !== "view"}
              accessibilityLabel={t("auth.phone")}
              containerStyle={{ marginBottom: 0 }}
            />
          </PremiumModalFieldShell>
        </View>
        {employeeModal !== "view" ? (
          <>
            <PremiumModalFieldShell>
              <Input
                containerClassName="mb-0"
                label={t("auth.password")}
                name="new-password"
                autoComplete="new-password"
                textContentType="newPassword"
                value={employeeForm.password}
                onChangeText={(v) => setEmployeeForm((f) => ({ ...f, password: v }))}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                placeholder={
                  employeeModal === "add"
                    ? t("admin.employee_password_optional", { defaultValue: "Leave blank to auto-generate" })
                    : t("admin.employee_password_unchanged", { defaultValue: "Leave blank to keep current password" })
                }
              />
            </PremiumModalFieldShell>
            <Text style={styles.premiumRoleSectionLabel}>{t("admin.role", { defaultValue: "Role" })}</Text>
            <Text style={styles.premiumRoleHint}>{t("admin.premium_role_hint", { defaultValue: "Tap a card — active role glows with a teal ring." })}</Text>
            <View style={[styles.premiumRoleGrid, { flexDirection: rowDir }]}>
              {EMPLOYEE_ROLE_OPTIONS.map((role) => {
                const active = employeeForm.role === role;
                return (
                  <Pressable
                    key={role}
                    onPress={() => setEmployeeForm((f) => ({ ...f, role }))}
                    {...(Platform.OS === "web" ? ({ type: "button" } as Record<string, unknown>) : {})}
                    style={({ pressed }) => [
                      styles.premiumRoleTile,
                      active && styles.premiumRoleTileActive,
                      pressed && styles.premiumRoleTilePressed,
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={role === "super_admin" ? "shield-crown" : role === "manager" ? "account-tie" : role === "receptionist" ? "desk" : role === "maintenance" ? "hammer-wrench" : role === "staff" ? "account-group" : "broom"}
                      size={20}
                      color={active ? colors.white : "#0f766e"}
                    />
                    <Text style={[styles.premiumRoleTileText, active && styles.premiumRoleTileTextActive]} numberOfLines={2}>
                      {role.replace(/_/g, " ")}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
      </AdminPremiumFormModal>
    </View>
  );
}

const styles = StyleSheet.create({
  mainScroll: { flex: 1, width: "100%", alignSelf: "stretch" },
  mainScrollContent: { paddingBottom: spacing[10], flexGrow: 1, width: "100%", maxWidth: "100%", alignSelf: "stretch" },
  hero: {
    width: "100%",
    alignSelf: "stretch",
    paddingHorizontal: spacing[4],
    /* paddingHorizontal overridden per breakpoint via edgePaddingX */
    paddingTop: spacing[4],
    paddingBottom: spacing[3],
    backgroundColor: "#f8fafc",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 4px 20px rgba(15, 23, 42, 0.06)" } as object) : {}),
  },
  heroTop: { alignItems: "flex-start", justifyContent: "space-between", gap: spacing[3], marginBottom: spacing[4] },
  heroTitles: { flex: 1, minWidth: 0 },
  heroKicker: { ...typography.xs, fontWeight: "700", color: colors.primary, letterSpacing: 1.2, textTransform: "uppercase" },
  heroTitle: { ...typography["2xl"], fontWeight: "800", color: colors.primaryDark, marginTop: spacing[1], letterSpacing: -0.5 },
  heroSubtitle: { ...typography.sm, color: colors.gray600, marginTop: spacing[2], lineHeight: 20, maxWidth: 560 },
  heroSubtitleEm: { fontStyle: "italic", fontWeight: "700", color: colors.gray800 },
  heroBadge: {
    alignItems: "center",
    gap: spacing[2],
    backgroundColor: colors.white,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  heroBadgeText: { ...typography.xl, fontWeight: "800", color: colors.primaryDark },
  subTabScroll: { gap: spacing[2], paddingRight: spacing[2] },
  subTabChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    maxWidth: 280,
    ...shadows.sm,
  },
  subTabChipActive: { backgroundColor: colors.primary, borderColor: colors.primaryDark },
  subTabTextCol: { flex: 1, minWidth: 0 },
  subTabLabel: { ...typography.sm, fontWeight: "800", color: colors.gray800 },
  subTabLabelActive: { color: colors.white },
  subTabHint: { ...typography.xs, color: colors.gray500, marginTop: 2, lineHeight: 16 },
  subTabHintActive: { color: "#e0e7ff" },
  heroFilters: {
    marginTop: spacing[3],
    paddingTop: spacing[3],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  heroFiltersLabel: { ...typography.xs, fontWeight: "800", color: colors.gray500, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: spacing[2] },
  section: { paddingHorizontal: spacing[4], paddingTop: spacing[4], width: "100%", maxWidth: "100%", alignSelf: "stretch" },
  toolbarCard: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing[4],
    ...shadows.sm,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 2px 14px rgba(15, 23, 42, 0.06)" } as object) : {}),
  },
  toolbarCardStack: {},
  toolbarRow: { alignItems: "center", gap: spacing[3], marginBottom: spacing[2] },
  toolbarRowNarrow: { alignItems: "stretch" },
  searchGrowStretch: { flex: 0, minWidth: "100%", width: "100%" as const },
  toolbarBtnBlock: { alignSelf: "stretch" },
  dateRangeRow: {
    alignItems: "center",
    gap: spacing[2],
    flexWrap: "wrap",
    marginBottom: spacing[2],
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[2],
    backgroundColor: colors.gray50,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dateRangeLabel: { ...typography.xs, fontWeight: "700", color: colors.gray600 },
  dateInput: {
    minWidth: 108,
    maxWidth: 140,
    ...typography.sm,
    color: colors.gray900,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: spacing[1],
    paddingHorizontal: spacing[2],
    backgroundColor: colors.white,
  },
  tableToolbarRow: { alignItems: "center", gap: spacing[3], flexWrap: "wrap", marginTop: spacing[2] },
  inlineSearchBox: {
    flex: 1,
    minWidth: 200,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    backgroundColor: colors.gray50,
  },
  inlineSearchInput: { flex: 1, ...typography.sm, color: colors.gray900, padding: 0, minHeight: 22 },
  columnsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: "#eff6ff",
  },
  columnsBtnPressed: { opacity: 0.88 },
  columnsBtnText: { ...typography.sm, fontWeight: "800", color: colors.primaryDark },
  searchGrow: { flex: 1, minWidth: 160 },
  toolbarBtn: { minWidth: 128 },
  typeChipScroll: { flexDirection: "row", alignItems: "center", gap: spacing[2], paddingVertical: spacing[1] },
  typeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[1],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    minHeight: 34,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.gray50,
  },
  typeChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  typeChipLabel: { ...typography.xs, fontWeight: "700", color: colors.gray700, maxWidth: 140 },
  typeChipLabelActive: { color: colors.white },
  loadingWrap: { paddingVertical: spacing[10], alignItems: "center", justifyContent: "center" },
  tableShell: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    overflow: "hidden",
    alignSelf: "stretch",
    width: "100%",
    maxWidth: "100%",
    ...shadows.sm,
  },
  tableScrollHint: {
    ...typography.xs,
    color: colors.gray500,
    paddingHorizontal: spacing[3],
    paddingTop: spacing[2],
    paddingBottom: spacing[1],
    fontStyle: "italic",
  },
  tableHScroll: { flexGrow: 0 },
  tableFluidOuter: {
    width: "100%",
    alignSelf: "stretch",
    flex: 1,
  },
  trFluid: {
    alignSelf: "stretch",
  },
  tableMinWidth: { minWidth: 720 },
  thead: {
    backgroundColor: "#172554",
    paddingVertical: 0,
    paddingHorizontal: 0,
    alignItems: "stretch",
    borderBottomWidth: 2,
    borderBottomColor: "rgba(15, 23, 42, 0.95)",
    ...(Platform.OS === "web" ? ({ boxShadow: "inset 0 -1px 0 rgba(255,255,255,0.12)" } as object) : {}),
  },
  thCell: {
    justifyContent: "center",
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[2],
    borderRadius: 0,
    borderRightWidth: 1,
    borderRightColor: "rgba(255,255,255,0.22)",
    minHeight: 48,
  },
  thCellFocused: {
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  thInner: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  thText: { ...typography.xs, fontWeight: "800", fontStyle: "italic", color: colors.white, textTransform: "uppercase", letterSpacing: 0.4, textAlign: "center" },
  tableBody: { maxHeight: 440, backgroundColor: colors.white },
  tr: {
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    paddingVertical: 0,
    paddingHorizontal: 0,
    alignItems: "stretch",
  },
  trAlt: { backgroundColor: "#f1f5f9" },
  tdCell: {
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    justifyContent: "center",
    minHeight: 48,
  },
  tdCellClip: { flex: 1, minWidth: 0, overflow: "hidden" },
  td: { ...typography.sm, fontWeight: "700", color: colors.gray900, flexShrink: 1 },
  tdMuted: { ...typography.sm, fontWeight: "700", color: colors.gray700, flexShrink: 1 },
  tdEmail: {
    fontWeight: "700",
  },
  tdSmall: { ...typography.xs, fontWeight: "700", color: colors.gray800 },
  statusCell: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  actionsCell: { gap: 6, flexWrap: "wrap", justifyContent: "flex-start", alignItems: "center", alignContent: "center" },
  cardList: { gap: spacing[3], width: "100%", maxWidth: "100%", alignSelf: "stretch" },
  userCard: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing[4],
    width: "100%",
    maxWidth: "100%",
    ...shadows.sm,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 2px 12px rgba(15, 23, 42, 0.06)" } as object) : {}),
  },
  userCardTight: {
    padding: spacing[3],
  },
  userCardHeader: { alignItems: "flex-start", justifyContent: "space-between", gap: spacing[3], marginBottom: spacing[2] },
  userCardTitleBlock: { flex: 1, minWidth: 0 },
  userCardName: { ...typography.base, fontWeight: "800", color: colors.gray900 },
  userCardEmail: { ...typography.sm, fontWeight: "600", color: colors.primary, marginTop: 4 },
  userCardStatus: { flexShrink: 0 },
  userCardMetaRow: { flexWrap: "wrap", gap: spacing[3], marginBottom: spacing[2] },
  userCardMetaRowStack: {
    gap: spacing[2],
    alignItems: "stretch",
  },
  userCardMetaItem: { flex: 1, minWidth: 120 },
  userCardMetaItemFull: {
    flex: 0,
    alignSelf: "stretch",
    minWidth: "100%",
    width: "100%",
  },
  userCardMetaLabel: { ...typography.xs, fontWeight: "700", color: colors.gray500, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 },
  userCardMetaValue: { ...typography.sm, fontWeight: "600", color: colors.gray800 },
  userCardPhoneMono: { ...(Platform.OS === "web" ? ({ fontVariantNumeric: "tabular-nums" } as object) : {}) },
  userCardJoined: { ...typography.xs, color: colors.gray600, marginBottom: spacing[3] },
  userCardActions: { flexWrap: "wrap", gap: spacing[2], alignItems: "center" },
  tableIconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "transparent",
  },
  tableIconBtnPressed: { opacity: 0.85 },
  blockMini: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  blockMiniWarn: { backgroundColor: "#fffbeb", borderColor: "#fcd34d" },
  blockMiniOk: { backgroundColor: "#ecfdf5", borderColor: "#6ee7b7" },
  tableEmpty: { paddingVertical: spacing[8], alignItems: "center", justifyContent: "center" },
  tableEmptyText: { ...typography.sm, color: colors.gray500, marginTop: spacing[2], textAlign: "center", paddingHorizontal: spacing[4] },
  paginationBar: {
    marginTop: spacing[4],
    padding: spacing[3],
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing[3],
  },
  paginationMeta: { ...typography.sm, color: colors.gray600, fontWeight: "600", flex: 1, minWidth: 160 },
  paginationBtns: { alignItems: "center", gap: spacing[2], flexWrap: "wrap" },
  pageArrowBtn: { minWidth: 40, paddingHorizontal: spacing[2] },
  rolesHeroPanel: {
    backgroundColor: "#0f172a",
    borderRadius: radius["2xl"],
    padding: spacing[5],
    marginBottom: spacing[5],
    ...(Platform.OS === "web" ? ({ boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)" } as object) : {}),
  },
  rolesHeroEyebrow: { ...typography.xs, fontWeight: "800", color: "#94a3b8", letterSpacing: 2, textTransform: "uppercase" },
  rolesHeroTitle: { ...typography["2xl"], fontWeight: "800", color: colors.white, marginTop: spacing[2], letterSpacing: -0.5 },
  rolesHeroLead: { ...typography.sm, color: "#cbd5e1", marginTop: spacing[3], lineHeight: 22, maxWidth: 640 },
  rolesHeroLeadEm: { fontStyle: "italic", fontWeight: "700", color: "#e2e8f0" },
  bentoGrid: { flexWrap: "wrap", gap: spacing[3], justifyContent: "flex-start" },
  bentoCard: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    ...shadows.sm,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 8px 28px rgba(15, 23, 42, 0.08)" } as object) : {}),
  },
  bentoCardFeatured: {
    width: "100%",
  },
  bentoCardHalf: {
    flex: 1,
    minWidth: 280,
    maxWidth: 480,
  },
  bentoCardFull: {
    width: "100%",
  },
  bentoCardTop: { alignItems: "flex-start", gap: spacing[3], marginBottom: spacing[3] },
  bentoIconRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  bentoHeadText: { flex: 1, minWidth: 0 },
  bentoRoleName: { ...typography.lg, fontWeight: "800", color: colors.gray900, letterSpacing: -0.3 },
  bentoScope: { ...typography.xs, color: colors.gray600, marginTop: spacing[1], lineHeight: 18, fontStyle: "italic" },
  bentoStatRow: { justifyContent: "space-between", alignItems: "center", paddingTop: spacing[3], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  bentoStatLabel: { ...typography.xs, fontWeight: "700", color: colors.gray500, textTransform: "uppercase", letterSpacing: 0.6 },
  bentoStatValue: { ...typography["2xl"], fontWeight: "800" },
  rolesFootnote: { flexDirection: "row", alignItems: "flex-start", gap: spacing[2], marginTop: spacing[5], padding: spacing[3], backgroundColor: "#eff6ff", borderRadius: radius.lg },
  rolesFootnoteText: { ...typography.sm, color: colors.gray700, flex: 1, lineHeight: 20 },
  premiumTwoCol: { flexDirection: "row", flexWrap: "wrap", gap: spacing[3] },
  premiumTwoColStack: { flexDirection: "column" },
  premiumFieldFullWidth: { width: "100%" },
  premiumMetaCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    padding: spacing[3],
    marginBottom: spacing[3],
    borderRadius: radius.lg,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderWidth: 1,
    borderColor: "rgba(30, 64, 175, 0.2)",
  },
  premiumMetaText: { ...typography.sm, color: colors.gray700, flex: 1 },
  premiumMetaStrong: { fontWeight: "800", color: colors.gray900 },
  premiumRoleSectionLabel: { ...typography.sm, fontWeight: "800", color: colors.gray800, marginTop: spacing[1], letterSpacing: 0.2 },
  premiumRoleHint: { ...typography.xs, color: colors.gray500, marginBottom: spacing[2], fontStyle: "italic" },
  premiumRoleGrid: { flexWrap: "wrap", gap: spacing[2], marginBottom: spacing[2] },
  premiumRoleTile: {
    minWidth: "30%",
    flexGrow: 1,
    maxWidth: "48%",
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[2],
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "rgba(15, 118, 110, 0.2)",
    alignItems: "center",
    gap: spacing[1],
    ...(Platform.OS === "web" ? ({ boxShadow: "0 2px 8px rgba(15, 118, 110, 0.08)" } as object) : {}),
  },
  premiumRoleTileActive: {
    backgroundColor: "#0d9488",
    borderColor: "#0f766e",
    ...(Platform.OS === "web" ? ({ boxShadow: "0 8px 20px rgba(13, 148, 136, 0.35)" } as object) : {}),
  },
  premiumRoleTilePressed: { opacity: 0.9 },
  premiumRoleTileText: { ...typography.xs, fontWeight: "700", color: "#115e59", textAlign: "center" },
  premiumRoleTileTextActive: { color: colors.white },
  modalOverlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "center", padding: spacing[5] },
  columnPickerCard: {
    backgroundColor: colors.white,
    borderRadius: radius["2xl"],
    padding: spacing[5],
    maxHeight: "88%",
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    ...shadows.lg,
  },
  columnPickerHeader: { alignItems: "center", justifyContent: "space-between", gap: spacing[3], marginBottom: spacing[2] },
  columnPickerTitle: { ...typography.lg, fontWeight: "800", color: colors.gray900, flex: 1 },
  columnPickerHint: { ...typography.xs, color: colors.gray500, marginBottom: spacing[3], lineHeight: 18 },
  columnPickerDone: { marginTop: spacing[4], alignSelf: "stretch" },
});
