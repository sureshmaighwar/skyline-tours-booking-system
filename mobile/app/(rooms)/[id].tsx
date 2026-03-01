/**
 * Room detail: dynamic route [id], image carousel, room info, price calculator, book now, related rooms.
 */
import React from "react";
import { View, Text, StyleSheet, ScrollView, Dimensions } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Button, Card } from "@/components/ui";
import { colors, spacing, typography } from "@/components/ui/theme";

const { width } = Dimensions.get("window");

export default function RoomDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.carousel}>
        <View style={styles.carouselSlide} />
        <Text style={styles.carouselPlaceholder}>Image carousel (placeholder)</Text>
      </View>

      <View style={styles.body}>
        <Text style={styles.roomNumber}>Room #{id ?? "—"}</Text>
        <Text style={styles.roomType}>Standard Room (placeholder)</Text>
        <Text style={styles.price}>$120 / night</Text>
        <Text style={styles.description}>Room details and amenities will load here.</Text>

        <View style={styles.calculator}>
          <Text style={styles.calcTitle}>Price calculator (placeholder)</Text>
          <Text style={styles.calcLine}>Check-in – Check-out × nights = Total</Text>
        </View>

        <Button
          title="Book now"
          onPress={() => router.push("/(booking)/checkout")}
          size="lg"
          style={styles.bookBtn}
        />

        <Text style={styles.relatedTitle}>Related rooms</Text>
        <Card>
          <Text style={styles.placeholderText}>Related rooms list (placeholder)</Text>
        </Card>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: spacing[8] },
  carousel: {
    width,
    height: 220,
    backgroundColor: colors.gray200,
    justifyContent: "center",
    alignItems: "center",
  },
  carouselSlide: { width: "100%", height: "100%" },
  carouselPlaceholder: { ...typography.sm, color: colors.gray500 },
  body: { padding: spacing[4] },
  roomNumber: { ...typography["2xl"], fontWeight: "700", marginBottom: spacing[1], color: colors.gray900 },
  roomType: { ...typography.lg, color: colors.gray600, marginBottom: spacing[2] },
  price: { ...typography.xl, fontWeight: "700", color: colors.primary, marginBottom: spacing[4] },
  description: { ...typography.sm, color: colors.gray600, marginBottom: spacing[4] },
  calculator: {
    padding: spacing[4],
    backgroundColor: colors.gray50,
    borderRadius: 8,
    marginBottom: spacing[4],
  },
  calcTitle: { ...typography.sm, fontWeight: "600", marginBottom: spacing[2] },
  calcLine: { ...typography.sm, color: colors.gray600 },
  bookBtn: { marginBottom: spacing[6] },
  relatedTitle: { ...typography.lg, fontWeight: "600", marginBottom: spacing[2], color: colors.gray900 },
  placeholderText: { ...typography.sm, color: colors.gray500, padding: spacing[4] },
});
