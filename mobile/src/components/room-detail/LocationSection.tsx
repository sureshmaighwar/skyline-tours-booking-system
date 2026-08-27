/**
 * Location: title, embedded map (web), address, nearby list, open in Google Maps.
 */
import React, { createElement } from "react";

import {
  View,
  Text,
  Pressable,
  I18nManager,
  StyleSheet,
  Share,
  Platform,
  Linking,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { colors } from "@/components/ui/theme";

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

function openInGoogleMaps(query: string) {
  const q = encodeURIComponent(query.trim());
  Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`);
}

export function LocationSection({
  address,
  nearby = DEFAULT_NEARBY,
  mapUrl,
}: LocationSectionProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;

  const resolvedAddress = address || "Skyline District, Downtown";
  const embedSrc =
    mapUrl ||
    (resolvedAddress
      ? `https://maps.google.com/maps?q=${encodeURIComponent(resolvedAddress)}&output=embed`
      : undefined);

  return (
    <View style={[styles.wrap, isRTL && styles.wrapRTL]}>
      <Text style={styles.title}>{t("room_detail.location")}</Text>

      {Platform.OS === "web" && embedSrc ? (
        <View style={styles.mapFrame}>
          {createElement("iframe", {
            title: "Property location",
            src: embedSrc,
            loading: "lazy",
            referrerPolicy: "no-referrer-when-downgrade",
            style: {
              width: "100%",
              height: 300,
              border: 0,
              borderRadius: 12,
            },
          })}
        </View>
      ) : (
        <Pressable
          onPress={() => openInGoogleMaps(resolvedAddress)}
          style={styles.mapPlaceholder}
          accessibilityRole="button"
          accessibilityLabel="Open map"
        >
          <MaterialCommunityIcons name="map-marker" size={48} color={colors.primary} />
          <Text style={styles.mapText}>Tap to open in Maps</Text>
        </Pressable>
      )}

      {resolvedAddress && (
        <View style={[styles.addressRow, isRTL && styles.addressRowRTL]}>
          <MaterialCommunityIcons name="map-marker-outline" size={22} color="#6b7280" style={isRTL ? { marginLeft: 8 } : { marginRight: 8 }} />
          <Text style={styles.address}>{resolvedAddress}</Text>
          <Pressable
            onPress={() => Share.share({ message: resolvedAddress })}
            style={styles.copyBtn}
            accessibilityLabel="Copy address"
          >
            <MaterialCommunityIcons name="content-copy" size={16} color={colors.primary} />
          </Pressable>
        </View>
      )}

      <Pressable
        onPress={() => openInGoogleMaps(resolvedAddress)}
        style={styles.mapsLink}
        accessibilityRole="link"
      >
        <MaterialCommunityIcons name="map-search" size={20} color={colors.primary} style={styles.mapsLinkIcon} />
        <Text style={styles.mapsLinkText}>Open in Google Maps</Text>
        <MaterialCommunityIcons name="open-in-new" size={18} color="#64748b" />
      </Pressable>

      <Text style={styles.nearbyTitle}>{t("room_detail.nearby_attractions")}</Text>
      <View style={styles.nearbyList}>
        {nearby.map((item, i) => (
          <View key={i} style={[styles.nearbyRow, isRTL && styles.nearbyRowRTL]}>
            <MaterialCommunityIcons name="chevron-right" size={18} color={colors.primary} style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined} />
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
  mapFrame: {
    marginBottom: 16,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#e5e7eb",
  },
  mapPlaceholder: {
    height: 300,
    backgroundColor: "#f3f4f6",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  mapsLink: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginBottom: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: "#eff6ff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#bfdbfe",
  },
  mapsLinkIcon: { marginRight: 8 },
  mapsLinkText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1e3a8a",
    flex: 1,
    marginRight: 8,
  },
  mapText: { fontSize: 14, color: "#6b7280", marginTop: 8 },
  mapBtn: { marginTop: 12, paddingVertical: 8, paddingHorizontal: 16, backgroundColor: colors.primary, borderRadius: 8 },
  mapBtnText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  addressRow: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  addressRowRTL: { flexDirection: "row-reverse" },
  address: { fontSize: 14, color: "#374151", flex: 1 },
  copyBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#dbeafe",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  nearbyTitle: { fontSize: 16, fontWeight: "600", color: "#111827", marginBottom: 12 },
  nearbyList: {},
  nearbyRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  nearbyRowRTL: { flexDirection: "row-reverse" },
  nearbyName: { flex: 1, fontSize: 14, color: "#374151", marginLeft: 4 },
  nearbyDist: { fontSize: 13, color: "#6b7280" },
});
