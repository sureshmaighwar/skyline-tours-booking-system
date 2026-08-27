/**
 * Admin Customers: list, search, block/unblock. ConfirmDialog for actions. Styled with adminStyles.
 */
import React, { useState } from "react";

import {
  View,
  Text,
  FlatList,
  RefreshControl,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
} from "react-native";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { SearchBar, Button, ConfirmDialog } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors } from "@/components/ui/theme";
import { getAdminCustomers, blockCustomer, unblockCustomer } from "@/services/admin.service";
import { adminStyles } from "@/styles/adminStyles";

export default function AdminCustomersScreen() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [confirmState, setConfirmState] = useState<{ visible: boolean; id: string; isActive: boolean }>({ visible: false, id: "", isActive: true });
  const queryClient = useQueryClient();
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? "row-reverse" as const : "row";

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["admin", "customers", search],
    queryFn: () => getAdminCustomers({ page_size: 50, search: search || undefined }),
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

  const customers = data?.results ?? [];

  const handleBlockPress = (id: string, isActive: boolean) => {
    setConfirmState({ visible: true, id, isActive });
  };

  const onConfirm = () => {
    if (confirmState.isActive) blockMutation.mutate(confirmState.id);
    else unblockMutation.mutate(confirmState.id);
  };

  return (
    <View style={adminStyles.screen}>
      <View style={adminStyles.searchBarWrap}>
        <SearchBar value={search} onChangeText={setSearch} placeholder={t("common.search")} />
      </View>
      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={customers}
          keyExtractor={(item) => String(item.id ?? item.uuid ?? item.email)}
          contentContainerStyle={adminStyles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            <View style={adminStyles.emptyState}>
              <Text style={adminStyles.emptyStateText}>{t("admin.customers_empty")}</Text>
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
                  {item.phone ? <Text style={adminStyles.statLabel}>{item.phone}</Text> : null}
                </View>
                <Button
                  title={item.is_active === false ? t("admin.unblock") : t("admin.block")}
                  variant={item.is_active === false ? "primary" : "danger"}
                  size="sm"
                  onPress={() => handleBlockPress(item.id ?? item.uuid, item.is_active !== false)}
                  style={styles.actionBtn}
                />
              </View>
            </FadeInViewDelayed>
          )}
        />
      )}
      <ConfirmDialog
        visible={confirmState.visible}
        title={confirmState.isActive ? t("admin.block") : t("admin.unblock")}
        message={
          confirmState.isActive ? t("admin.customer_block_confirm") : t("admin.customer_unblock_confirm")
        }
        confirmLabel={confirmState.isActive ? t("admin.block") : t("admin.unblock")}
        cancelLabel={t("common.cancel")}
        onConfirm={onConfirm}
        onCancel={() => setConfirmState((s) => ({ ...s, visible: false }))}
        variant={confirmState.isActive ? "danger" : "primary"}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  actionBtn: { alignSelf: "flex-start", marginTop: 8 },
});
