/**
 * Confirmation: success placeholder, booking reference, details summary, action buttons.
 */
import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Button } from "@/components/ui";
import { colors, spacing, typography } from "@/components/ui/theme";

export default function ConfirmationScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ bookingId?: string }>();
  const ref = params.bookingId ?? "SKY-XXXXXX";

  return (
    <View style={styles.container}>
      <Text style={styles.emoji}>✓</Text>
      <Text style={styles.title}>Booking confirmed</Text>
      <Text style={styles.message}>Thank you for booking with Skyline Tours.</Text>

      <View style={styles.card}>
        <Text style={styles.ref}>Reference: {ref}</Text>
        <Text style={styles.detail}>Room • Check-in – Check-out</Text>
        <Text style={styles.detail}>Total: $0.00 (placeholder)</Text>
      </View>

      <View style={styles.actions}>
        <Button title="View booking" onPress={() => router.push("/(account)/bookings")} variant="outline" />
        <Button title="Back to rooms" onPress={() => router.replace("/(rooms)")} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: spacing[6],
    justifyContent: "center",
    alignItems: "center",
  },
  emoji: { fontSize: 48, marginBottom: spacing[4] },
  title: { ...typography["2xl"], fontWeight: "700", marginBottom: spacing[2], textAlign: "center", color: colors.gray900 },
  message: { ...typography.sm, color: colors.gray600, marginBottom: spacing[6], textAlign: "center" },
  card: {
    width: "100%",
    padding: spacing[4],
    backgroundColor: colors.gray50,
    borderRadius: 12,
    marginBottom: spacing[6],
  },
  ref: { ...typography.lg, fontWeight: "600", marginBottom: spacing[2], color: colors.gray900 },
  detail: { ...typography.sm, color: colors.gray600 },
  actions: { width: "100%", gap: spacing[3] },
});
