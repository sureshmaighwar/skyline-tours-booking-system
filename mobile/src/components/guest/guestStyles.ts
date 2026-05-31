import { Platform, StyleSheet } from "react-native";

import { colors, guestLayout, radius, shadows, surfaces } from "@/components/ui/theme";

export const guestPageStyles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: surfaces.page,
  },
  content: {
    width: "100%",
    maxWidth: guestLayout.maxWidth,
    alignSelf: "center",
    paddingHorizontal: guestLayout.pagePadding,
  },
  card: {
    backgroundColor: surfaces.card,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 4px 24px rgba(30, 58, 138, 0.08), 0 1px 3px rgba(15, 23, 42, 0.04)" }
      : {}),
  },
});
