/**
 * Rooms stack layout: header with search placeholder.
 */
import { Stack } from "expo-router";
import { View, Text, StyleSheet } from "react-native";
import { colors, typography } from "@/components/ui/theme";

export default function RoomsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTitle: "Rooms",
        headerRight: () => (
          <View style={styles.searchPlaceholder}>
            <Text style={styles.searchText}>Search</Text>
          </View>
        ),
      }}
    />
  );
}

const styles = StyleSheet.create({
  searchPlaceholder: { marginRight: 16 },
  searchText: { ...typography.sm, color: colors.primary, fontWeight: "500" },
});
