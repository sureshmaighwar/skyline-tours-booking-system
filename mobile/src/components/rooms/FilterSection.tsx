/**
 * Collapsible filter section for FilterDrawer.
 */
import React, { useState } from "react";

import { View, Text, Pressable, I18nManager, StyleSheet } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

export interface FilterSectionProps {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

export function FilterSection({ title, children, defaultOpen = true }: FilterSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const isRTL = I18nManager.isRTL;

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        style={[styles.header, isRTL && styles.headerRTL]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Text style={styles.title}>{title}</Text>
        <MaterialCommunityIcons
          name={open ? "chevron-up" : "chevron-down"}
          size={22}
          color="#374151"
        />
      </Pressable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
    paddingBottom: 16,
  },
  wrapRTL: {
    writingDirection: "rtl",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  headerRTL: {
    flexDirection: "row-reverse",
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
    color: "#111827",
  },
  body: {
    paddingTop: 4,
  },
});
