/**
 * RoomCard: image carousel, room number/type, price, availability badge, top 3 amenities, pressable.
 */
import React, { useState } from "react";
import { View, Text, Image, Pressable, ScrollView, Dimensions, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { colors, spacing, typography, radius, shadows } from "./theme";
import { Badge } from "./Badge";
import type { Room } from "@shared/types";

const { width } = Dimensions.get("window");
const CARD_WIDTH = width - spacing[8];
const IMG_HEIGHT = 160;

export interface RoomCardProps {
  room: Room;
  onPress?: () => void;
}

const amenityIcons: Record<string, string> = {
  wifi: "📶",
  tv: "📺",
  ac: "❄️",
  bath: "🛁",
  coffee: "☕",
  default: "✨",
};

function getAmenityIcon(name: string): string {
  const key = String(name).toLowerCase();
  return amenityIcons[key] ?? amenityIcons.default;
}

export function RoomCard({ room, onPress }: RoomCardProps) {
  const router = useRouter();
  const [imgIndex, setImgIndex] = useState(0);
  const images = room.images?.length ? room.images : ["https://via.placeholder.com/400x240?text=Room"];
  const roomType = typeof room.room_type === "object" ? room.room_type.name : `Type ${room.room_type}`;
  const amenities = Array.isArray(room.amenities)
    ? (room.amenities as { id: number; name: string }[]).slice(0, 3)
    : [];
  const status = room.status ?? "available";
  const isAvailable = status.toLowerCase() === "available";

  const handlePress = () => {
    if (onPress) onPress();
    else router.push(`/(rooms)/${room.id}`);
  };

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [styles.card, shadows.md, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`Room ${room.room_number}, ${roomType}, ${room.price_per_night} per night`}
    >
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / CARD_WIDTH);
          setImgIndex(i);
        }}
        style={styles.carousel}
      >
        {images.map((uri, i) => (
          <Image
            key={i}
            source={{ uri: typeof uri === "string" ? uri : String(uri) }}
            style={[styles.img, { width: CARD_WIDTH, height: IMG_HEIGHT }]}
            resizeMode="cover"
          />
        ))}
      </ScrollView>
      <View style={styles.dots}>
        {images.map((_, i) => (
          <View
            key={i}
            style={[styles.dot, i === imgIndex && styles.dotActive]}
          />
        ))}
      </View>
      <View style={styles.body}>
        <View style={styles.row}>
          <Text style={styles.roomNumber}>Room {room.room_number}</Text>
          <Badge variant={isAvailable ? "success" : "warning"} size="sm">
            {status}
          </Badge>
        </View>
        <Text style={styles.roomType}>{roomType}</Text>
        <Text style={styles.price}>${room.price_per_night}/night</Text>
        {amenities.length > 0 ? (
          <View style={styles.amenities}>
            {amenities.map((a) => (
              <Text key={a.id} style={styles.amenityIcon}>
                {getAmenityIcon(a.name)}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    overflow: "hidden",
    marginBottom: spacing[4],
  },
  pressed: {
    opacity: 0.95,
  },
  carousel: {
    height: IMG_HEIGHT,
  },
  img: {
    height: IMG_HEIGHT,
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    position: "absolute",
    top: IMG_HEIGHT - 16,
    left: 0,
    right: 0,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  dotActive: {
    backgroundColor: colors.white,
  },
  body: {
    padding: spacing[4],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing[1],
  },
  roomNumber: {
    ...typography.lg,
    fontWeight: "700",
    color: colors.gray900,
  },
  roomType: {
    ...typography.sm,
    color: colors.gray600,
    marginBottom: spacing[2],
  },
  price: {
    ...typography.base,
    fontWeight: "600",
    color: colors.primary,
  },
  amenities: {
    flexDirection: "row",
    marginTop: spacing[2],
    gap: spacing[2],
  },
  amenityIcon: {
    fontSize: 18,
  },
});

export default RoomCard;
