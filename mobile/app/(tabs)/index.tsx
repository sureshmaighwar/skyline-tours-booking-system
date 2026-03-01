/**
 * Home Screen: header, search widget, featured rooms placeholder, quick actions.
 * Bottom nav is provided by (tabs)/_layout.
 */
import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Header, Button, Card } from "@/components/ui";
import { colors, spacing, typography } from "@/components/ui/theme";

export default function HomeScreen() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState("");

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Header title="Skyline Tours" logo />

      <View style={styles.searchSection}>
        <Text style={styles.sectionTitle}>Find your stay</Text>
        <View style={styles.searchRow}>
          <View style={styles.searchField}>
            <Text style={styles.label}>Check-in</Text>
            <Text style={styles.placeholder}>Select date</Text>
          </View>
          <View style={styles.searchField}>
            <Text style={styles.label}>Check-out</Text>
            <Text style={styles.placeholder}>Select date</Text>
          </View>
        </View>
        <View style={styles.searchField}>
          <Text style={styles.label}>Guests</Text>
          <Text style={styles.placeholder}>1 guest</Text>
        </View>
        <Button title="Search" onPress={() => router.push("/(tabs)/rooms")} size="md" />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Featured rooms</Text>
        <Card>
          <Text style={styles.placeholderBlock}>Featured rooms list (placeholder)</Text>
        </Card>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Quick actions</Text>
        <View style={styles.quickActions}>
          <Pressable style={styles.quickAction} onPress={() => router.push("/(tabs)/rooms")}>
            <Text style={styles.quickActionText}>Browse rooms</Text>
          </Pressable>
          <Pressable style={styles.quickAction} onPress={() => router.push("/(account)/bookings")}>
            <Text style={styles.quickActionText}>My bookings</Text>
          </Pressable>
          <Pressable style={styles.quickAction} onPress={() => router.push("/(account)/profile")}>
            <Text style={styles.quickActionText}>Profile</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: spacing[8] },
  searchSection: {
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.gray200,
  },
  section: { padding: spacing[4] },
  sectionTitle: {
    ...typography.lg,
    fontWeight: "600",
    marginBottom: spacing[3],
    color: colors.gray900,
  },
  searchRow: { flexDirection: "row", gap: spacing[4], marginBottom: spacing[3] },
  searchField: {
    flex: 1,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
    borderWidth: 1,
    borderColor: colors.gray300,
    borderRadius: 8,
  },
  label: { ...typography.xs, color: colors.gray600, marginBottom: 4 },
  placeholder: { ...typography.sm, color: colors.gray500 },
  placeholderBlock: { ...typography.sm, color: colors.gray500, padding: spacing[4] },
  quickActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] },
  quickAction: {
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[4],
    backgroundColor: colors.primary,
    borderRadius: 8,
  },
  quickActionText: { ...typography.sm, color: colors.white, fontWeight: "600" },
});
