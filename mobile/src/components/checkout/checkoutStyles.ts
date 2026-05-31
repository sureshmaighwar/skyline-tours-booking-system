import { StyleSheet, Platform } from "react-native";

import { colors, radius, shadows, spacing, surfaces, typography } from "@/components/ui/theme";

export const checkoutStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: surfaces.page,
  },
  stickyHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: surfaces.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[3],
    ...shadows.card,
  },
  scroll: { flex: 1 },
  card: {
    backgroundColor: surfaces.card,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing[5],
    marginBottom: spacing[4],
    ...shadows.card,
  },
  cardRTL: {},
  cardTitle: {
    ...typography.xl,
    fontWeight: "800",
    color: colors.gray900,
    marginBottom: spacing[4],
  },
  textRTL: {
    textAlign: "right",
  },
  rowReverse: {
    flexDirection: "row-reverse",
  },
});

export const checkoutWebHover =
  Platform.OS === "web" ? ({ cursor: "pointer" } as object) : {};
