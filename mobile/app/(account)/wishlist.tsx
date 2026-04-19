/**
 * Wishlist: grid of saved rooms. Polished empty state, error handling, responsive layout.
 */
import React from "react";

import {
  View,
  Text,
  FlatList,
  Pressable,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button, RoomCard } from "@/components/ui";
import { colors, spacing, radius, shadows, typography } from "@/components/ui/theme";
import { getRooms } from "@/services/rooms.service";
import type { Room } from "@/shared";
import { useWishlistStore } from "@/store/wishlistStore";

const CARD_GAP = 12;
const PADDING = 16;

export default function WishlistScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { roomIds, remove } = useWishlistStore();

  const numCols = width >= 900 ? 3 : width >= 520 ? 2 : 1;
  const maxW = Math.min(1100, width);
  const innerPad = Math.max(16, (width - maxW) / 2);
  const cardWidth = (maxW - innerPad * 2 - CARD_GAP * (numCols - 1)) / numCols;

  const {
    data: roomsData,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ["rooms", "wishlist", roomIds],
    queryFn: async () => {
      if (roomIds.length === 0) return { results: [] as Room[], count: 0 };
      const all = await getRooms({ page_size: 100 });
      return {
        results: all.results.filter((r) => roomIds.includes(r.id)),
        count: 0,
      };
    },
    enabled: roomIds.length > 0,
  });

  const rooms = roomsData?.results ?? [];
  const isRTL = I18nManager.isRTL;

  if (roomIds.length === 0) {
    return (
      <View style={styles.emptyPage}>
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconRing}>
            <MaterialCommunityIcons name="heart-outline" size={48} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>{t("profile.no_wishlist")}</Text>
          <Text style={styles.emptySubtitle}>{t("profile.no_wishlist_sub")}</Text>
          <Button title={t("rooms.browse")} onPress={() => router.push("/(tabs)/rooms")} variant="primary" size="lg" style={styles.emptyCta} />
          <Pressable onPress={() => router.push("/(tabs)/")} style={styles.secondaryLink}>
            <MaterialCommunityIcons name="home-variant-outline" size={18} color={colors.primary} />
            <Text style={styles.secondaryLinkText}>{t("profile.customer_dashboard")}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (isLoading && rooms.length === 0) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (isError) {
    return (
      <View style={styles.centered}>
        <MaterialCommunityIcons name="cloud-off-outline" size={56} color={colors.error} />
        <Text style={styles.errorTitle}>{t("common.error")}</Text>
        <Text style={styles.errorSub}>{t("errors.server_error")}</Text>
        <Button title={t("common.retry")} onPress={() => refetch()} variant="primary" style={{ marginTop: 16, minWidth: 160 }} />
      </View>
    );
  }

  return (
    <FlatList
      data={rooms}
      keyExtractor={(item) => String(item.id)}
      numColumns={numCols}
      contentContainerStyle={{ paddingHorizontal: innerPad, paddingTop: PADDING, paddingBottom: 32, maxWidth: maxW, alignSelf: "center", width: "100%" }}
      columnWrapperStyle={
        numCols > 1
          ? {
              flexDirection: isRTL ? "row-reverse" : "row",
              gap: CARD_GAP,
              marginBottom: CARD_GAP,
            }
          : undefined
      }
      ListHeaderComponent={
        isRefetching ? (
          <View style={styles.inlineRefresh}>
            <ActivityIndicator size="small" color={colors.primary} />
          </View>
        ) : null
      }
      ListEmptyComponent={
        <View style={styles.listEmpty}>
          <Text style={styles.errorSub}>{t("profile.no_wishlist")}</Text>
          <Button title={t("rooms.browse")} onPress={() => router.push("/(tabs)/rooms")} variant="outline" />
        </View>
      }
      renderItem={({ item }) => (
        <View style={{ width: numCols === 1 ? "100%" : cardWidth }}>
          <RoomCard
            room={item}
            variant="grid"
            cardWidth={numCols === 1 ? width - innerPad * 2 : cardWidth}
            onPress={() => router.push(`/(rooms)/${item.id}`)}
            onWishlistPress={() => remove(item.id)}
            isWishlisted
          />
          <Pressable
            onPress={() =>
              router.push({
                pathname: "/(booking)/checkout",
                params: { roomId: String(item.id) },
              })
            }
            style={styles.bookBtn}
          >
            <Text style={styles.bookBtnText}>{t("booking.book_now")}</Text>
          </Pressable>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  emptyPage: {
    flex: 1,
    backgroundColor: colors.gray50,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing[5],
  },
  emptyCard: {
    maxWidth: 420,
    width: "100%",
    alignItems: "center",
    backgroundColor: colors.white,
    borderRadius: radius["2xl"],
    paddingVertical: spacing[10],
    paddingHorizontal: spacing[6],
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.lg,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 12px 40px rgba(30,64,175,0.12)" } as object) : {}),
  },
  emptyIconRing: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.primaryLight + "18",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing[5],
  },
  emptyTitle: {
    ...typography.xl,
    fontWeight: "800",
    color: colors.gray900,
    textAlign: "center",
    marginBottom: spacing[2],
  },
  emptySubtitle: {
    ...typography.sm,
    color: colors.gray600,
    textAlign: "center",
    marginBottom: spacing[6],
    lineHeight: 22,
    paddingHorizontal: spacing[2],
  },
  emptyCta: { minWidth: 220, width: "100%" },
  secondaryLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: spacing[5],
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  secondaryLinkText: { ...typography.sm, fontWeight: "700", color: colors.primary },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing[6],
    backgroundColor: colors.gray50,
  },
  errorTitle: { ...typography.lg, fontWeight: "800", marginTop: 12, color: colors.gray900 },
  errorSub: { ...typography.sm, color: colors.gray600, textAlign: "center", marginTop: 8 },
  inlineRefresh: { paddingVertical: 8, alignItems: "center" },
  listEmpty: { paddingVertical: 40, alignItems: "center", gap: 12 },
  bookBtn: {
    marginTop: 10,
    paddingVertical: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: "center",
    ...shadows.sm,
  },
  bookBtnText: { color: colors.white, fontWeight: "800", fontSize: 14 },
});
