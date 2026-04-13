import React from "react";

import { View, Text, StyleSheet } from "react-native";

import { useTranslation } from "react-i18next";

export default function AdminMaintenanceScreen() {
  const { t } = useTranslation();
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{t("admin.maintenance_title", { defaultValue: "Maintenance" })}</Text>
      <Text style={styles.sub}>
        {t("admin.maintenance_subtitle", { defaultValue: "Track property maintenance alongside room status from Rooms." })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 24, backgroundColor: "#f8fafc" },
  title: { fontSize: 22, fontWeight: "700", color: "#0f172a", marginBottom: 8 },
  sub: { fontSize: 15, color: "#64748b", lineHeight: 22 },
});
