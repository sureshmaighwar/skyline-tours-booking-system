/**
 * Admin Users tab: sub-tabs Customers, Employees, Roles. Full CRUD, in-app add employee.
 */
import React, { useState } from "react";

import {
  View,
  Text,
  FlatList,
  ScrollView,
  Pressable,
  RefreshControl,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { SearchBar, Button, ConfirmDialog, Input } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors } from "@/components/ui/theme";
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
  createAdminEmployee,
  deleteAdminEmployee,
  getAdminUserTypes,
} from "@/services/admin.service";
import { adminStyles } from "@/styles/adminStyles";

type SubTab = "customers" | "employees" | "roles";

const ROLES = [
  { key: "super_admin", label: "Super Admin" },
  { key: "manager", label: "Manager" },
  { key: "receptionist", label: "Receptionist" },
  { key: "maintenance", label: "Maintenance" },
  { key: "customer", label: "Customer" },
];

export default function AdminUsersScreen() {
  const { t } = useTranslation();
  const [subTab, setSubTab] = useState<SubTab>("customers");
  const [search, setSearch] = useState("");
  const [confirmState, setConfirmState] = useState<{ visible: boolean; id: string; isActive: boolean }>({ visible: false, id: "", isActive: true });
  const [deleteCustomerId, setDeleteCustomerId] = useState<string | null>(null);
  const [customerModal, setCustomerModal] = useState<"add" | "view" | "edit" | null>(null);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [customerForm, setCustomerForm] = useState({ email: "", first_name: "", last_name: "", phone: "" });
  const [employeeModal, setEmployeeModal] = useState(false);
  const [employeeForm, setEmployeeForm] = useState({ email: "", first_name: "", last_name: "", phone: "", password: "", role: "receptionist" });
  const [deleteEmployeeId, setDeleteEmployeeId] = useState<string | null>(null);
  const [customersPage, setCustomersPage] = useState(1);
  const [employeesPage, setEmployeesPage] = useState(1);
  const [customerUserTypeId, setCustomerUserTypeId] = useState<number | undefined>();
  const [employeeUserTypeId, setEmployeeUserTypeId] = useState<number | undefined>();
  const queryClient = useQueryClient();
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? "row-reverse" as const : "row";
  const pageSize = 20;

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["admin", "customers", search, customersPage, customerUserTypeId],
    queryFn: () =>
      getAdminCustomers({
        page: customersPage,
        page_size: pageSize,
        search: search || undefined,
        user_type_id: customerUserTypeId,
      }),
    enabled: subTab === "customers",
  });

  const { data: employeesData, isLoading: employeesLoading, refetch: refetchEmployees } = useQuery({
    queryKey: ["admin", "employees", search, employeesPage, employeeUserTypeId],
    queryFn: () =>
      getAdminEmployees({
        page: employeesPage,
        page_size: pageSize,
        search: search || undefined,
        user_type_id: employeeUserTypeId,
      }),
    enabled: subTab === "employees",
  });

  const { data: userTypesData } = useQuery({
    queryKey: ["admin", "user-types", "filter"],
    queryFn: () => getAdminUserTypes({ page_size: 100 }),
    enabled: subTab === "employees" || subTab === "customers",
  });

  const { data: roleCounts = {} } = useQuery({
    queryKey: ["admin", "role-counts"],
    queryFn: getAdminRoleCounts,
    enabled: subTab === "roles",
  });

  const { data: customerDetail } = useQuery({
    queryKey: ["admin", "customer", editingCustomerId],
    queryFn: () => getAdminCustomerById(editingCustomerId!),
    enabled: !!editingCustomerId && (customerModal === "view" || customerModal === "edit"),
  });

  const blockMutation = useMutation({
    mutationFn: (id: string) => blockCustomer(id),
    onSuccess: () => {
      setConfirmState((s) => ({ ...s, visible: false }));
      queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
    },
  });
  const unblockMutation = useMutation({
    mutationFn: (id: string) => unblockCustomer(id),
    onSuccess: () => {
      setConfirmState((s) => ({ ...s, visible: false }));
      queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
    },
  });

  const createCustomerMutation = useMutation({
    mutationFn: createAdminCustomer,
    onSuccess: () => {
      setCustomerModal(null);
      setCustomerForm({ email: "", first_name: "", last_name: "", phone: "" });
      queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
    },
  });
  const updateCustomerMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => updateAdminCustomer(id, payload),
    onSuccess: () => {
      setCustomerModal(null);
      setEditingCustomerId(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "customer"] });
    },
  });
  const deleteCustomerMutation = useMutation({
    mutationFn: deleteAdminCustomer,
    onSuccess: () => {
      setDeleteCustomerId(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
    },
  });
  const createEmployeeMutation = useMutation({
    mutationFn: createAdminEmployee,
    onSuccess: () => {
      setEmployeeModal(false);
      setEmployeeForm({ email: "", first_name: "", last_name: "", phone: "", password: "", role: "receptionist" });
      queryClient.invalidateQueries({ queryKey: ["admin", "employees"] });
    },
  });
  const deleteEmployeeMutation = useMutation({
    mutationFn: deleteAdminEmployee,
    onSuccess: () => {
      setDeleteEmployeeId(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "employees"] });
    },
  });

  const customers = data?.results ?? [];
  const employees = employeesData?.results ?? [];

  const handleBlockPress = (id: string, isActive: boolean) => {
    setConfirmState({ visible: true, id, isActive });
  };

  const onConfirm = () => {
    if (confirmState.isActive) blockMutation.mutate(confirmState.id);
    else unblockMutation.mutate(confirmState.id);
  };

  const openViewCustomer = (item: any) => {
    setEditingCustomerId(item.id ?? item.uuid);
    setCustomerForm({
      email: item.email ?? "",
      first_name: item.first_name ?? "",
      last_name: item.last_name ?? "",
      phone: item.phone ?? "",
    });
    setCustomerModal("view");
  };
  const openEditCustomer = (item: any) => {
    setEditingCustomerId(item.id ?? item.uuid);
    setCustomerForm({
      email: item.email ?? "",
      first_name: item.first_name ?? "",
      last_name: item.last_name ?? "",
      phone: item.phone ?? "",
    });
    setCustomerModal("edit");
  };
  const openAddCustomer = () => {
    setCustomerForm({ email: "", first_name: "", last_name: "", phone: "" });
    setCustomerModal("add");
  };
  const saveCustomer = () => {
    if (customerModal === "add") {
      if (!customerForm.email?.trim()) return;
      createCustomerMutation.mutate(customerForm);
    } else if (customerModal === "edit" && editingCustomerId) {
      updateCustomerMutation.mutate({ id: editingCustomerId, payload: customerForm });
    }
  };
  const saveEmployee = () => {
    if (!employeeForm.email?.trim()) return;
    if (!employeeForm.password?.trim()) return;
    createEmployeeMutation.mutate(employeeForm);
  };

  const subTabs: { key: SubTab; label: string }[] = [
    { key: "customers", label: t("admin.customers") },
    { key: "employees", label: t("admin.employees") },
    { key: "roles", label: t("admin.roles") },
  ];

  return (
    <View style={adminStyles.screen}>
      <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
        {subTabs.map((st) => {
          const active = subTab === st.key;
          return (
            <Pressable
              key={st.key}
              onPress={() => setSubTab(st.key)}
              style={[adminStyles.filterChip, active ? adminStyles.filterChipActive : adminStyles.filterChipInactive]}
            >
              <Text style={[adminStyles.filterChipText, active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive]}>{st.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {subTab === "customers" && (
        <>
          <View style={[styles.headerRow, { flexDirection: rowDir }]}>
            <View style={[adminStyles.searchBarWrap, { flex: 1 }]}>
              <SearchBar value={search} onChangeText={setSearch} placeholder={t("common.search")} />
            </View>
            <Button title={t("admin.add_customer", { defaultValue: "Add Customer" })} onPress={openAddCustomer} size="sm" style={styles.addBtn} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
              <Pressable
                onPress={() => {
                  setCustomerUserTypeId(undefined);
                  setCustomersPage(1);
                }}
                style={[
                  adminStyles.filterChip,
                  customerUserTypeId == null ? adminStyles.filterChipActive : adminStyles.filterChipInactive,
                ]}
              >
                <Text
                  style={[
                    adminStyles.filterChipText,
                    customerUserTypeId == null ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive,
                  ]}
                >
                  {t("reservations.filter_all")}
                </Text>
              </Pressable>
              {(userTypesData?.results ?? []).map((ut) => (
                <Pressable
                  key={ut.id}
                  onPress={() => {
                    setCustomerUserTypeId(ut.id);
                    setCustomersPage(1);
                  }}
                  style={[
                    adminStyles.filterChip,
                    customerUserTypeId === ut.id ? adminStyles.filterChipActive : adminStyles.filterChipInactive,
                  ]}
                >
                  <Text
                    style={[
                      adminStyles.filterChipText,
                      customerUserTypeId === ut.id ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive,
                    ]}
                  >
                    {ut.type}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
          {data?.count != null && (
            <Text style={[adminStyles.statLabel, { marginBottom: 8 }]}>{t("admin.total_count", { defaultValue: "Total" })}: {data.count}</Text>
          )}
          {isLoading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : (
            <>
              <FlatList
                data={customers}
                keyExtractor={(item) => String(item.id ?? item.uuid ?? item.email)}
                contentContainerStyle={adminStyles.scrollContent}
                refreshControl={
                  <RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} colors={[colors.primary]} />
                }
                ListEmptyComponent={
                  <View style={adminStyles.emptyState}>
                    <Text style={adminStyles.emptyStateText}>No customers</Text>
                  </View>
                }
                renderItem={({ item, index }: { item: any; index: number }) => (
                <FadeInViewDelayed delayMs={Math.min(index * 40, 200)}>
                  <View style={[adminStyles.card, { flexDirection: rowDir }]}>
                    <Pressable style={{ flex: 1 }} onPress={() => openViewCustomer(item)}>
                      <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>
                        {[item.first_name, item.last_name].filter(Boolean).join(" ") || item.email}
                      </Text>
                      <Text style={adminStyles.statLabel}>{item.email}</Text>
                      {item.user_type?.type || item.role ? (
                        <Text style={adminStyles.statLabel}>
                          {t("user_types.label")}: {item.user_type?.type ?? item.role}
                        </Text>
                      ) : null}
                      {item.phone ? <Text style={adminStyles.statLabel}>{item.phone}</Text> : null}
                    </Pressable>
                    <View style={[styles.iconRow, { flexDirection: rowDir }]}>
                      <Pressable onPress={() => openViewCustomer(item)} style={styles.iconBtn} accessibilityLabel={t("common.view")}>
                        <MaterialCommunityIcons name="eye-outline" size={22} color={colors.primary} />
                      </Pressable>
                      <Pressable onPress={() => openEditCustomer(item)} style={styles.iconBtn} accessibilityLabel={t("common.edit")}>
                        <MaterialCommunityIcons name="pencil-outline" size={22} color={colors.primary} />
                      </Pressable>
                      <Pressable onPress={() => setDeleteCustomerId(item.id ?? item.uuid)} style={styles.iconBtn} accessibilityLabel={t("common.delete")}>
                        <MaterialCommunityIcons name="delete-outline" size={22} color={colors.error} />
                      </Pressable>
                      <Button
                        title={item.is_active === false ? t("admin.unblock") : t("admin.block")}
                        variant={item.is_active === false ? "primary" : "danger"}
                        size="sm"
                        onPress={() => handleBlockPress(item.id ?? item.uuid, item.is_active !== false)}
                        style={styles.actionBtn}
                      />
                    </View>
                  </View>
                </FadeInViewDelayed>
              )}
              />
              {data && (data.next || data.previous) && (
                <View style={[styles.paginationRow, { flexDirection: rowDir }]}>
                  <Button title={t("common.previous", { defaultValue: "Previous" })} variant="outline" size="sm" onPress={() => setCustomersPage((p) => Math.max(1, p - 1))} disabled={!data.previous} />
                  <Text style={adminStyles.statLabel}>{customersPage} / {Math.max(1, Math.ceil((data.count ?? 0) / pageSize))}</Text>
                  <Button title={t("common.next", { defaultValue: "Next" })} variant="outline" size="sm" onPress={() => setCustomersPage((p) => p + 1)} disabled={!data.next} />
                </View>
              )}
            </>
          )}
        </>
      )}

      {subTab === "employees" && (
        <>
          <View style={[styles.headerRow, { flexDirection: rowDir }]}>
            <View style={[adminStyles.searchBarWrap, { flex: 1 }]}>
              <SearchBar value={search} onChangeText={setSearch} placeholder={t("common.search")} />
            </View>
            <Button title={t("admin.add_employee", { defaultValue: "Add Employee" })} onPress={() => setEmployeeModal(true)} size="sm" style={styles.addBtn} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
              <Pressable
                onPress={() => {
                  setEmployeeUserTypeId(undefined);
                  setEmployeesPage(1);
                }}
                style={[
                  adminStyles.filterChip,
                  employeeUserTypeId == null ? adminStyles.filterChipActive : adminStyles.filterChipInactive,
                ]}
              >
                <Text
                  style={[
                    adminStyles.filterChipText,
                    employeeUserTypeId == null ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive,
                  ]}
                >
                  {t("reservations.filter_all")}
                </Text>
              </Pressable>
              {(userTypesData?.results ?? []).map((ut) => (
                <Pressable
                  key={ut.id}
                  onPress={() => {
                    setEmployeeUserTypeId(ut.id);
                    setEmployeesPage(1);
                  }}
                  style={[
                    adminStyles.filterChip,
                    employeeUserTypeId === ut.id ? adminStyles.filterChipActive : adminStyles.filterChipInactive,
                  ]}
                >
                  <Text
                    style={[
                      adminStyles.filterChipText,
                      employeeUserTypeId === ut.id ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive,
                    ]}
                  >
                    {ut.type}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
          {employeesData?.count != null && (
            <Text style={[adminStyles.statLabel, { marginBottom: 8 }]}>{t("admin.total_count", { defaultValue: "Total" })}: {employeesData.count}</Text>
          )}
          {employeesLoading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : (
            <>
              <FlatList
                data={employees}
                keyExtractor={(item) => String(item.id ?? item.uuid ?? item.email)}
                contentContainerStyle={adminStyles.scrollContent}
                refreshControl={<RefreshControl refreshing={false} onRefresh={() => refetchEmployees()} colors={[colors.primary]} />}
                ListEmptyComponent={
                  <View style={adminStyles.emptyState}>
                    <Text style={adminStyles.emptyStateText}>No employees. Add one using the button above.</Text>
                  </View>
                }
                renderItem={({ item, index }: { item: any; index: number }) => (
                <FadeInViewDelayed delayMs={Math.min(index * 40, 200)}>
                  <View style={[adminStyles.card, { flexDirection: rowDir }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>
                        {[item.first_name, item.last_name].filter(Boolean).join(" ") || item.email}
                      </Text>
                      <Text style={adminStyles.statLabel}>{item.email}</Text>
                      <Text style={adminStyles.statLabel}>
                        {t("user_types.label")}: {item.user_type?.type ?? item.role ?? "—"}
                      </Text>
                    </View>
                    <View style={[styles.iconRow, { flexDirection: rowDir }]}>
                      <Pressable onPress={() => setDeleteEmployeeId(item.id ?? item.uuid)} style={styles.iconBtn} accessibilityLabel={t("common.delete")}>
                        <MaterialCommunityIcons name="delete-outline" size={22} color={colors.error} />
                      </Pressable>
                    </View>
                  </View>
                </FadeInViewDelayed>
              )}
              />
              {employeesData && (employeesData.next || employeesData.previous) && (
                <View style={[styles.paginationRow, { flexDirection: rowDir }]}>
                  <Button title={t("common.previous", { defaultValue: "Previous" })} variant="outline" size="sm" onPress={() => setEmployeesPage((p) => Math.max(1, p - 1))} disabled={!employeesData.previous} />
                  <Text style={adminStyles.statLabel}>{employeesPage} / {Math.max(1, Math.ceil((employeesData.count ?? 0) / pageSize))}</Text>
                  <Button title={t("common.next", { defaultValue: "Next" })} variant="outline" size="sm" onPress={() => setEmployeesPage((p) => p + 1)} disabled={!employeesData.next} />
                </View>
              )}
            </>
          )}
        </>
      )}

      {subTab === "roles" && (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={adminStyles.scrollContent}>
          <Text style={adminStyles.sectionTitle}>{t("admin.roles")}</Text>
          <View style={adminStyles.card}>
            {ROLES.map((r, i) => (
              <Pressable key={r.key} onPress={() => { setSubTab("customers"); setSearch(r.key); }}>
                <FadeInViewDelayed delayMs={i * 40}>
                  <View style={[adminStyles.listItem, { flexDirection: rowDir }, i === ROLES.length - 1 && adminStyles.listItemLast]}>
                    <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>{r.label}</Text>
                    <Text style={adminStyles.statLabel}>{t("admin.user_count", { defaultValue: "Users" })}: {roleCounts[r.key] ?? 0}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={20} color={colors.gray500} />
                  </View>
                </FadeInViewDelayed>
              </Pressable>
            ))}
          </View>
          <Text style={[adminStyles.statLabel, { marginTop: 16 }]}>{t("admin.roles_hint")}</Text>
        </ScrollView>
      )}

      <ConfirmDialog
        visible={confirmState.visible}
        title={confirmState.isActive ? t("admin.block") : t("admin.unblock")}
        message={confirmState.isActive ? "Block this customer?" : "Unblock this customer?"}
        confirmLabel={confirmState.isActive ? t("admin.block") : t("admin.unblock")}
        cancelLabel={t("common.cancel")}
        onConfirm={onConfirm}
        onCancel={() => setConfirmState((s) => ({ ...s, visible: false }))}
        variant={confirmState.isActive ? "danger" : "primary"}
      />
      <ConfirmDialog
        visible={!!deleteCustomerId}
        title={t("common.delete")}
        message="Delete this customer? This cannot be undone."
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => deleteCustomerId && deleteCustomerMutation.mutate(deleteCustomerId)}
        onCancel={() => setDeleteCustomerId(null)}
        variant="danger"
      />
      <ConfirmDialog
        visible={!!deleteEmployeeId}
        title={t("common.delete")}
        message="Remove this employee?"
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => deleteEmployeeId && deleteEmployeeMutation.mutate(deleteEmployeeId)}
        onCancel={() => setDeleteEmployeeId(null)}
        variant="danger"
      />

      <Modal visible={customerModal !== null} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalContent}>
            <Text style={adminStyles.sectionTitle}>
              {customerModal === "add" ? (t("admin.add_customer") ?? "Add customer") : customerModal === "view" ? (t("common.view") ?? "View") : (t("common.edit") ?? "Edit")}
            </Text>
            {(customerModal === "view" || customerModal === "edit") && (customerDetail?.user_type || customerDetail?.user_type_id) ? (
              <Text style={[adminStyles.statLabel, { marginBottom: 8 }]}>
                {t("user_types.label")}: {customerDetail.user_type?.type ?? "—"}
              </Text>
            ) : null}
            <Input label={t("auth.email")} value={customerForm.email} onChangeText={(v) => setCustomerForm((f) => ({ ...f, email: v }))} editable={customerModal !== "view"} keyboardType="email-address" />
            <Input label={t("auth.first_name")} value={customerForm.first_name} onChangeText={(v) => setCustomerForm((f) => ({ ...f, first_name: v }))} editable={customerModal !== "view"} />
            <Input label={t("auth.last_name")} value={customerForm.last_name} onChangeText={(v) => setCustomerForm((f) => ({ ...f, last_name: v }))} editable={customerModal !== "view"} />
            <Input label={t("auth.phone")} value={customerForm.phone} onChangeText={(v) => setCustomerForm((f) => ({ ...f, phone: v }))} editable={customerModal !== "view"} keyboardType="phone-pad" />
            <View style={[styles.modalActions, { flexDirection: rowDir }]}>
              <Button title={t("common.cancel")} variant="outline" onPress={() => { setCustomerModal(null); setEditingCustomerId(null); }} />
              {customerModal !== "view" && <Button title={t("common.save")} onPress={saveCustomer} isLoading={createCustomerMutation.isPending || updateCustomerMutation.isPending} />}
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      <Modal visible={employeeModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalContent}>
            <Text style={adminStyles.sectionTitle}>{t("admin.add_employee") ?? "Add employee"}</Text>
            <Input label={t("auth.email")} value={employeeForm.email} onChangeText={(v) => setEmployeeForm((f) => ({ ...f, email: v }))} keyboardType="email-address" />
            <Input label={t("auth.first_name")} value={employeeForm.first_name} onChangeText={(v) => setEmployeeForm((f) => ({ ...f, first_name: v }))} />
            <Input label={t("auth.last_name")} value={employeeForm.last_name} onChangeText={(v) => setEmployeeForm((f) => ({ ...f, last_name: v }))} />
            <Input label={t("auth.phone")} value={employeeForm.phone} onChangeText={(v) => setEmployeeForm((f) => ({ ...f, phone: v }))} keyboardType="phone-pad" />
            <Input label={t("auth.password")} value={employeeForm.password} onChangeText={(v) => setEmployeeForm((f) => ({ ...f, password: v }))} secureTextEntry placeholder="Required for new employee" />
            <View style={styles.roleRow}>
              <Text style={adminStyles.statLabel}>Role</Text>
              <View style={[styles.roleChips, { flexDirection: rowDir }]}>
                {["receptionist", "manager", "maintenance", "super_admin"].map((role) => (
                  <Pressable key={role} onPress={() => setEmployeeForm((f) => ({ ...f, role }))} style={[styles.roleChip, employeeForm.role === role && styles.roleChipActive]}>
                    <Text style={[adminStyles.filterChipText, employeeForm.role === role && adminStyles.filterChipTextActive]}>{role.replace("_", " ")}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={[styles.modalActions, { flexDirection: rowDir }]}>
              <Button title={t("common.cancel")} variant="outline" onPress={() => setEmployeeModal(false)} />
              <Button title={t("common.save")} onPress={saveEmployee} isLoading={createEmployeeMutation.isPending} />
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  actionBtn: { alignSelf: "flex-start", marginTop: 8 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  addBtn: { minWidth: 120 },
  iconRow: { alignItems: "center", gap: 8 },
  iconBtn: { padding: 8 },
  paginationRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 12 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 24 },
  modalContent: { backgroundColor: "#fff", borderRadius: 16, padding: 24, maxHeight: "90%" },
  modalActions: { marginTop: 16, gap: 12 },
  roleRow: { marginBottom: 16 },
  roleChips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  roleChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: colors.gray200 },
  roleChipActive: { backgroundColor: colors.primary },
});
