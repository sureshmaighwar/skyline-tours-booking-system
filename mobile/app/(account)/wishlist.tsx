/**
 * Wishlist: grid of saved rooms. Remove from wishlist, Book Now. Empty state. RTL, i18n.
 */
import React from "react";

import {
  View,
  Text,
  FlatList,
  Pressable,
  I18nManager,
  Dimensions,
  ActivityIndicator,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button, RoomCard } from "@/components/ui";
import { colors } from "@/components/ui/theme";
import { getRooms } from "@/services/rooms.service";
import type { Room } from "@/shared";
import { useWishlistStore } from "@/store/wishlistStore";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const CARD_GAP = 12;
const PADDING = 16;
const CARD_WIDTH = (SCREEN_WIDTH - PADDING * 2 - CARD_GAP) / 2;

export default function WishlistScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { roomIds, remove } = useWishlistStore();

  const { data: roomsData, isLoading } = useQuery({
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
      <View className="flex-1 bg-gray-50 justify-center items-center px-6">
        <MaterialCommunityIcons
          name="heart-outline"
          size={72}
          color={colors.gray400}
          style={{ marginBottom: 24 }}
        />
        <Text className="text-xl font-semibold text-gray-900 mb-2 text-center">
          {t("profile.no_wishlist")}
        </Text>
        <Text className="text-gray-500 text-center mb-8">
          {t("profile.no_wishlist")}
        </Text>
        <Button
          title={t("rooms.browse")}
          onPress={() => router.push("/(tabs)/rooms")}
        />
      </View>
    );
  }

  if (isLoading && rooms.length === 0) {
    return (
      <View className="flex-1 justify-center items-center">
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <FlatList
      data={rooms}
      keyExtractor={(item) => String(item.id)}
      numColumns={2}
      contentContainerStyle={{ padding: PADDING, paddingBottom: 32 }}
      columnWrapperStyle={{
        flexDirection: isRTL ? "row-reverse" : "row",
        gap: CARD_GAP,
        marginBottom: CARD_GAP,
      }}
      ListEmptyComponent={
        <View className="flex-1 justify-center items-center py-12">
          <Text className="text-gray-500">{t("profile.no_wishlist")}</Text>
        </View>
      }
      renderItem={({ item }) => (
        <View style={{ width: CARD_WIDTH }}>
          <RoomCard
            room={item}
            variant="grid"
            cardWidth={CARD_WIDTH}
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
            className="mt-2 py-2 rounded-lg bg-primary items-center"
          >
            <Text className="text-white font-semibold text-sm">
              {t("booking.book_now")}
            </Text>
          </Pressable>
        </View>
      )}
    />
  );
}
