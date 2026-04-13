import React from "react";

import { View, Text, StyleSheet, Pressable } from "react-native";

import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

export default function StaffRoomsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{t("staff.rooms_title", { defaultValue: "Rooms" })}</Text>
      <Text style={styles.sub}>
        {t("staff.rooms_subtitle", { defaultValue: "Open the full room directory in the guest app layout." })}
      </Text>
      <Pressable style={styles.btn} onPress={() => router.push("/(tabs)/rooms")}>
        <Text style={styles.btnText}>{t("staff.open_room_directory", { defaultValue: "Browse rooms" })}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 24, backgroundColor: "#f8fafc" },
  title: { fontSize: 22, fontWeight: "700", color: "#0f172a", marginBottom: 8 },
  sub: { fontSize: 15, color: "#64748b", lineHeight: 22, marginBottom: 20 },
  btn: {
    alignSelf: "flex-start",
    backgroundColor: "#1e40af",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
