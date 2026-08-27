/**
 * Description: "About This Room" 24px, full description, highlights with checkmarks, read more/less.
 */
import React, { useState } from "react";

import { View, Text, Pressable, useWindowDimensions, I18nManager, StyleSheet } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { colors } from "@/components/ui/theme";

export interface DescriptionSectionProps {
  description?: string;
  highlights?: string[];
  space?: string;
  neighborhood?: string;
  gettingAround?: string;
}

const MAX_LENGTH = 320;

export function DescriptionSection({
  description,
  highlights = [],
  space,
  neighborhood,
  gettingAround,
}: DescriptionSectionProps) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;
  const [expanded, setExpanded] = useState(false);

  const content = description || "";
  const needsToggle = content.length > MAX_LENGTH;
  const displayContent = needsToggle && !expanded ? content.slice(0, MAX_LENGTH) + "…" : content;

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <Text style={styles.title}>{t("room_detail.about_this_room")}</Text>
      {content ? (
        <>
          <Text style={styles.body}>{displayContent}</Text>
          {needsToggle && (
            <Pressable onPress={() => setExpanded((e) => !e)} style={styles.readMore}>
              <Text style={styles.readMoreText}>
                {expanded ? t("room_detail.read_less") : t("room_detail.read_more")}
              </Text>
            </Pressable>
          )}
        </>
      ) : null}
      {highlights.length > 0 && (
        <View style={styles.highlights}>
          {highlights.map((item, i) => (
            <View key={i} style={[styles.highlightRow, isRTL && styles.highlightRowRTL]}>
              <MaterialCommunityIcons name="check-circle" size={20} color={colors.primary} style={isRTL ? { marginLeft: 8 } : { marginRight: 8 }} />
              <Text style={styles.highlightText}>{item}</Text>
            </View>
          ))}
        </View>
      )}
      {space && (
        <>
          <Text style={styles.subtitle}>{t("rooms.space")}</Text>
          <Text style={styles.body}>{space}</Text>
        </>
      )}
      {neighborhood && (
        <>
          <Text style={styles.subtitle}>{t("rooms.neighborhood")}</Text>
          <Text style={styles.body}>{neighborhood}</Text>
        </>
      )}
      {gettingAround && (
        <>
          <Text style={styles.subtitle}>{t("rooms.getting_around")}</Text>
          <Text style={styles.body}>{gettingAround}</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 24, paddingVertical: 24, paddingBottom: 32 },
  wrapRTL: { writingDirection: "rtl" },
  title: { fontSize: 24, fontWeight: "700", color: "#111827", marginBottom: 16 },
  subtitle: { fontSize: 18, fontWeight: "600", color: "#111827", marginTop: 16, marginBottom: 8 },
  body: { fontSize: 16, color: "#6b7280", lineHeight: 24 },
  readMore: { marginTop: 8 },
  readMoreText: { fontSize: 14, fontWeight: "600", color: "#3b82f6" },
  highlights: { marginTop: 16 },
  highlightRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  highlightRowRTL: { flexDirection: "row-reverse" },
  highlightText: { fontSize: 15, color: "#374151", flex: 1 },
});
