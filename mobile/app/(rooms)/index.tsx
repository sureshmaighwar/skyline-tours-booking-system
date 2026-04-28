/**
 * Rooms list: filter, sort, FlatList room cards, pull to refresh, loading skeleton, empty state.
 */
import React, { useState } from "react";

import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  Pressable,
} from "react-native";

import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { RoomCard, Button } from "@/components/ui";
import { colors, spacing, typography } from "@/components/ui/theme";

const PLACEHOLDER_ROOMS: { id: number; room_number: string; room_type: { id: number; name: string }; price_per_night: string; status?: string }[] = [];

export default function RoomsListScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortBy, setSortBy] = useState<"price" | "name">("price");

  const onRefresh = async () => {
    setRefreshing(true);
    await new Promise((r) => setTimeout(r, 800));
    setRefreshing(false);
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.skeleton}>
          <View style={[styles.skeletonCard, styles.skeletonLine]} />
          <View style={[styles.skeletonCard, styles.skeletonLine]} />
          <View style={[styles.skeletonCard, styles.skeletonLine]} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Pressable style={styles.toolbarBtn} onPress={() => setFilterOpen(!filterOpen)}>
          <Text style={styles.toolbarBtnText}>{t("rooms_index.filter")}</Text>
        </Pressable>
        <Pressable style={styles.toolbarBtn} onPress={() => setSortBy(sortBy === "price" ? "name" : "price")}>
          <Text style={styles.toolbarBtnText}>
            {t("rooms_index.sort_label", {
              by: sortBy === "price" ? t("rooms_index.sort_value_price") : t("rooms_index.sort_value_name"),
            })}
          </Text>
        </Pressable>
      </View>

      <FlatList
        data={PLACEHOLDER_ROOMS}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={PLACEHOLDER_ROOMS.length === 0 ? styles.emptyContainer : styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{t("rooms_index.empty_title")}</Text>
            <Text style={styles.emptySubtitle}>{t("rooms_index.empty_subtitle")}</Text>
            <Button title={t("rooms_index.refresh")} onPress={onRefresh} variant="outline" size="sm" style={styles.emptyBtn} />
          </View>
        }
        renderItem={({ item }) => (
          <RoomCard
            room={{
              id: item.id,
              room_name: null,
              room_number: item.room_number,
              room_type: item.room_type,
              price_per_night: item.price_per_night,
              status: item.status,
            }}
            onPress={() => router.push(`/(rooms)/${item.id}`)}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  toolbar: { flexDirection: "row", padding: spacing[4], gap: spacing[2] },
  toolbarBtn: {
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[4],
    backgroundColor: colors.gray100,
    borderRadius: 8,
  },
  toolbarBtnText: { ...typography.sm, fontWeight: "500", color: colors.gray800 },
  listContent: { padding: spacing[4], paddingBottom: spacing[8] },
  emptyContainer: { flex: 1 },
  empty: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing[8],
  },
  emptyTitle: { ...typography.lg, fontWeight: "600", marginBottom: spacing[2], color: colors.gray800 },
  emptySubtitle: { ...typography.sm, color: colors.gray500, textAlign: "center", marginBottom: spacing[4] },
  emptyBtn: {},
  skeleton: { padding: spacing[4], gap: spacing[4] },
  skeletonCard: { height: 200, backgroundColor: colors.gray200, borderRadius: 12 },
  skeletonLine: { height: 24, marginTop: 8 },
});
