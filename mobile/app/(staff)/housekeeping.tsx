import React from "react";

import { View, Text, StyleSheet } from "react-native";

import { useTranslation } from "react-i18next";

export default function StaffHousekeepingScreen() {
  const { t } = useTranslation();
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{t("staff.housekeeping_title", { defaultValue: "Housekeeping" })}</Text>
      <Text style={styles.sub}>
        {t("staff.housekeeping_subtitle", { defaultValue: "Room status and cleaning schedules will appear here." })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 24, backgroundColor: "#f8fafc" },
  title: { fontSize: 22, fontWeight: "700", color: "#0f172a", marginBottom: 8 },
  sub: { fontSize: 15, color: "#64748b", lineHeight: 22 },
});
