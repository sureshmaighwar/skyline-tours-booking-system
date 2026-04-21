/**
 * Shared admin panel styles – cards, stats, filters, lists.
 * Use with theme colors for consistency.
 */
import { StyleSheet, Platform } from "react-native";

import { colors, spacing, radius, typography, shadows } from "@/components/ui/theme";

const cardShadow =
  Platform.OS === "web"
    ? { boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }
    : { ...shadows.sm };

export const adminStyles = StyleSheet.create({
  screen: {
    flex: 1,
    width: "100%",
    maxWidth: "100%",
    alignSelf: "stretch",
    backgroundColor: colors.gray50,
  },
  scrollContent: {
    padding: spacing[4],
    paddingBottom: spacing[8],
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
    marginBottom: spacing[3],
  },
  filterChip: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.lg,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
  },
  filterChipInactive: {
    backgroundColor: colors.gray200,
  },
  filterChipText: {
    ...typography.sm,
    fontWeight: "600",
  },
  filterChipTextActive: {
    color: colors.white,
  },
  filterChipTextInactive: {
    color: colors.gray700,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing[4],
    marginBottom: spacing[3],
    borderWidth: 1,
    borderColor: colors.border,
    ...cardShadow,
  },
  cardTight: {
    padding: spacing[3],
    marginBottom: spacing[2],
  },
  statCard: {
    flex: 1,
    minWidth: 140,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.border,
    ...cardShadow,
  },
  statValue: {
    ...typography.xl,
    fontWeight: "700",
    color: colors.gray900,
    marginTop: spacing[2],
  },
  statLabel: {
    ...typography.sm,
    color: colors.gray500,
    marginTop: 2,
  },
  sectionTitle: {
    ...typography.base,
    fontWeight: "700",
    color: colors.gray900,
    marginBottom: spacing[3],
  },
  quickActionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
  },
  alertBox: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing[3],
    borderRadius: radius.lg,
    borderWidth: 1,
    marginBottom: spacing[2],
  },
  alertWarning: {
    backgroundColor: "#fffbeb",
    borderColor: colors.warningLight,
  },
  alertInfo: {
    backgroundColor: "#eff6ff",
    borderColor: colors.secondaryLight,
  },
  alertText: {
    ...typography.sm,
    marginLeft: spacing[2],
  },
  alertTextWarning: { color: "#92400e" },
  alertTextInfo: { color: colors.primary },
  listItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.gray100,
  },
  listItemLast: {
    borderBottomWidth: 0,
  },
  emptyState: {
    paddingVertical: spacing[12],
    alignItems: "center",
  },
  emptyStateText: {
    ...typography.sm,
    color: colors.gray500,
  },
  searchBarWrap: {
    marginBottom: spacing[2],
  },
});
