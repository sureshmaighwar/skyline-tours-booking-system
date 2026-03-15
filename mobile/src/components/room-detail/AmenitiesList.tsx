/**
 * Amenities: title 24px, grid 4 cols desktop / 2 mobile, icon 24px, show more.
 */
import React, { useState } from "react";
import { View, Text, Pressable, useWindowDimensions, I18nManager, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { MaterialCommunityIcons } from "@expo/vector-icons";

const AMENITY_ICONS: Record<string, string> = {
  wifi: "wifi",
  ac: "air-conditioner",
  heating: "radiator",
  tv: "television",
  security: "shield-check",
  housekeeping: "broom",
  parking: "parking",
  gym: "dumbbell",
  pool: "pool",
  kitchen: "silverware-fork-knife",
  hair_dryer: "hair-dryer",
  towels: "towel",
  linens: "bed",
  smoke_detector: "smoke-detector",
  first_aid: "medical-bag",
};

function getAmenitySlug(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("wifi") || n === "wifi") return "wifi";
  if (n.includes("air") || n.includes("conditioning") || n === "ac") return "ac";
  if (n.includes("heat")) return "heating";
  if (n.includes("tv") || n.includes("television")) return "tv";
  if (n.includes("security")) return "security";
  if (n.includes("housekeeping") || n.includes("cleaning")) return "housekeeping";
  if (n.includes("parking")) return "parking";
  if (n.includes("gym") || n.includes("fitness")) return "gym";
  if (n.includes("pool")) return "pool";
  if (n.includes("kitchen")) return "kitchen";
  if (n.includes("hair") || n.includes("dryer")) return "hair_dryer";
  if (n.includes("towel")) return "towels";
  if (n.includes("linen") || n.includes("bed")) return "linens";
  if (n.includes("smoke") || n.includes("detector")) return "smoke_detector";
  if (n.includes("first") || n.includes("aid")) return "first_aid";
  return name.toLowerCase().replace(/\s+/g, "_");
}

function getAmenityIcon(name: string): string {
  const key = getAmenitySlug(name);
  return AMENITY_ICONS[key] ?? "star";
}

export interface AmenitiesListProps {
  amenities: { id: number; name: string }[] | string[];
}

const INITIAL_SHOW = 12;

export function AmenitiesList({ amenities }: AmenitiesListProps) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;
  const [showAll, setShowAll] = useState(false);

  const list = Array.isArray(amenities)
    ? amenities.map((a) => (typeof a === "string" ? a : a.name))
    : [];

  if (list.length === 0) {
    return (
      <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
        <Text style={styles.title}>{t("rooms.amenities")}</Text>
        <Text style={styles.empty}>{t("common.loading")}</Text>
      </View>
    );
  }

  const numCols = width >= 768 ? 4 : 2;
  const itemWidth = numCols === 4 ? "25%" : "50%";
  const visible = showAll ? list : list.slice(0, INITIAL_SHOW);
  const hasMore = list.length > INITIAL_SHOW;

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <Text style={styles.title}>{t("rooms.amenities")}</Text>
      <View style={styles.grid}>
        {visible.map((name, i) => (
          <View key={i} style={[styles.item, isRTL && styles.itemRTL, { width: itemWidth }]}>
            <MaterialCommunityIcons
              name={getAmenityIcon(name) as any}
              size={24}
              color="#1e40af"
              style={isRTL ? { marginLeft: 10 } : { marginRight: 10 }}
            />
            <Text style={styles.label} numberOfLines={1}>
              {t(`amenities.${getAmenitySlug(name)}`) || name}
            </Text>
          </View>
        ))}
      </View>
      {hasMore && !showAll && (
        <Pressable onPress={() => setShowAll(true)} style={styles.showMoreWrap}>
          <Text style={styles.showMore}>{t("room_detail.show_more_amenities")}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 24, paddingVertical: 24, paddingBottom: 32 },
  wrapRTL: { writingDirection: "rtl" },
  title: { fontSize: 24, fontWeight: "700", color: "#111827", marginBottom: 16 },
  empty: { fontSize: 14, color: "#6b7280" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  item: { flexDirection: "row", alignItems: "center", width: "50%", marginBottom: 12 },
  itemRTL: { flexDirection: "row-reverse" },
  label: { fontSize: 14, color: "#6b7280", flex: 1 },
  showMoreWrap: { marginTop: 8 },
  showMore: { fontSize: 14, fontWeight: "600", color: "#3b82f6" },
});
