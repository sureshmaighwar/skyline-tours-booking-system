import React from "react";
import { View, Text, StyleSheet } from "react-native";

import { Button } from "@/components/ui";
import { colors, spacing, typography } from "@/components/ui/theme";

export interface ReservationsEmptyStateProps {
  variant: "empty" | "no_results";
  onClearFilters?: () => void;
  onResetSearch?: () => void;
  labelFor: (key: string, def: string) => string;
}

export function ReservationsEmptyState({
  variant,
  onClearFilters,
  onResetSearch,
  labelFor,
}: ReservationsEmptyStateProps) {
  const isNoResults = variant === "no_results";
  return (
    <View style={styles.wrap} accessibilityRole="summary">
      <Text style={styles.emoji}>{isNoResults ? "🔎" : "📋"}</Text>
      <Text style={styles.title}>
        {isNoResults
          ? labelFor("reservations.no_results_title", "No reservations match")
          : labelFor("reservations.empty_title", "No reservations found")}
      </Text>
      <Text style={styles.sub}>
        {isNoResults
          ? labelFor("reservations.no_results_hint", "Try adjusting filters or search.")
          : labelFor("reservations.empty_hint", "When bookings arrive they will appear here.")}
      </Text>
      {onClearFilters ? (
        <Button
          title={labelFor("reservations.clear_all_filters", "Clear all filters")}
          variant="outline"
          onPress={onClearFilters}
          style={{ marginTop: spacing[4] }}
        />
      ) : null}
      {isNoResults && onResetSearch ? (
        <Button
          title={labelFor("reservations.reset_search", "Reset search")}
          variant="outline"
          onPress={onResetSearch}
          style={{ marginTop: spacing[2] }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    paddingVertical: spacing[10],
    paddingHorizontal: spacing[4],
  },
  emoji: { fontSize: 48, marginBottom: spacing[3] },
  title: { ...typography.xl, fontWeight: "700", color: colors.gray900, textAlign: "center" },
  sub: {
    ...typography.sm,
    color: colors.gray600,
    textAlign: "center",
    marginTop: spacing[2],
    maxWidth: 320,
  },
});
