/**
 * Related rooms: horizontal scroll of room cards. RTL.
 */
import React from "react";

import { View, Text, FlatList, Dimensions, I18nManager, StyleSheet, Pressable } from "react-native";

import { useTranslation } from "react-i18next";

import { RoomCard } from "@/components/ui";
import type { Room } from "@/shared";

const CARD_WIDTH = Dimensions.get("window").width * 0.72;
const GAP = 12;

const styles = StyleSheet.create({
  sectionTitle: { fontSize: 24, fontWeight: "700", color: "#111827", paddingHorizontal: 24, marginBottom: 16 },
});

export interface RelatedRoomsSectionProps {
  rooms: Room[];
  onRoomPress?: (room: Room) => void;
  onViewAllPress?: () => void;
}

export function RelatedRoomsSection({ rooms, onRoomPress, onViewAllPress }: RelatedRoomsSectionProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;

  if (rooms.length === 0) return null;

  return (
    <View className="mb-8" style={isRTL ? { writingDirection: "rtl" } : undefined}>
      <View style={{ paddingHorizontal: 24, marginBottom: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={[styles.sectionTitle, { paddingHorizontal: 0, marginBottom: 0 }]}>{t("room_detail.you_may_also_like")}</Text>
        {onViewAllPress && (
          <Pressable onPress={onViewAllPress}>
            <Text style={{ color: "#3b82f6", fontWeight: "600", fontSize: 13 }}>{t("home.featured.view_all")}</Text>
          </Pressable>
        )}
      </View>
      <FlatList
        data={rooms}
        keyExtractor={(item) => String(item.id)}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: GAP }}
        style={isRTL ? { writingDirection: "rtl" } : undefined}
        renderItem={({ item }) => (
          <View style={{ width: CARD_WIDTH }}>
            <RoomCard room={item} variant="grid" cardWidth={CARD_WIDTH} onPress={onRoomPress ? () => onRoomPress(item) : undefined} />
          </View>
        )}
      />
    </View>
  );
}
