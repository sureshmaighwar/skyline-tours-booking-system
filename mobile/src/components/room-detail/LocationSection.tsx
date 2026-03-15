/**
 * Location: title 24px, map placeholder 300px, address, nearby attractions, show full map.
 */
import React from "react";
import { View, Text, Pressable, I18nManager, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { MaterialCommunityIcons } from "@expo/vector-icons";

export interface LocationSectionProps {
  address?: string;
  /** e.g. [{ name: "Airport", distance: "15 km" }] */
  nearby?: { name: string; distance: string }[];
  mapUrl?: string;
  onShowFullMap?: () => void;
}

const DEFAULT_NEARBY = [
  { name: "Airport", distance: "15 km" },
  { name: "City center", distance: "5 km" },
  { name: "Public transport", distance: "500 m" },
  { name: "Restaurants", distance: "200 m" },
  { name: "Shopping", distance: "1 km" },
];

export function LocationSection({
  address,
  nearby = DEFAULT_NEARBY,
  mapUrl,
  onShowFullMap,
}: LocationSectionProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <Text style={styles.title}>{t("room_detail.location")}</Text>

      <View style={styles.mapPlaceholder}>
        <MaterialCommunityIcons name="map-marker" size={48} color="#1e40af" />
        <Text style={styles.mapText}>
          {mapUrl ? t("room_detail.show_full_map") : "Map"}
        </Text>
        {mapUrl && (
          <Pressable onPress={onShowFullMap} style={styles.mapBtn}>
            <Text style={styles.mapBtnText}>{t("room_detail.show_full_map")}</Text>
          </Pressable>
        )}
      </View>

      {address && (
        <View style={[styles.addressRow, isRTL && styles.addressRowRTL]}>
          <MaterialCommunityIcons name="map-marker-outline" size={22} color="#6b7280" style={isRTL ? { marginLeft: 8 } : { marginRight: 8 }} />
          <Text style={styles.address}>{address}</Text>
        </View>
      )}

      <Text style={styles.nearbyTitle}>{t("room_detail.nearby_attractions")}</Text>
      <View style={styles.nearbyList}>
        {nearby.map((item, i) => (
          <View key={i} style={[styles.nearbyRow, isRTL && styles.nearbyRowRTL]}>
            <MaterialCommunityIcons name="chevron-right" size={18} color="#1e40af" style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined} />
            <Text style={styles.nearbyName}>{item.name}</Text>
            <Text style={styles.nearbyDist}>{item.distance}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 24, paddingVertical: 24, paddingBottom: 32 },
  wrapRTL: { writingDirection: "rtl" },
  title: { fontSize: 24, fontWeight: "700", color: "#111827", marginBottom: 16 },
  mapPlaceholder: {
    height: 300,
    backgroundColor: "#f3f4f6",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  mapText: { fontSize: 14, color: "#6b7280", marginTop: 8 },
  mapBtn: { marginTop: 12, paddingVertical: 8, paddingHorizontal: 16, backgroundColor: "#1e40af", borderRadius: 8 },
  mapBtnText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  addressRow: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  addressRowRTL: { flexDirection: "row-reverse" },
  address: { fontSize: 14, color: "#374151", flex: 1 },
  nearbyTitle: { fontSize: 16, fontWeight: "600", color: "#111827", marginBottom: 12 },
  nearbyList: {},
  nearbyRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  nearbyRowRTL: { flexDirection: "row-reverse" },
  nearbyName: { flex: 1, fontSize: 14, color: "#374151", marginLeft: 4 },
  nearbyDist: { fontSize: 13, color: "#6b7280" },
});
