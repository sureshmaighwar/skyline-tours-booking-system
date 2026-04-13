/**
 * Admin Roles & Permissions: list roles (static). Styled with adminStyles.
 */
import React from "react";

import { View, Text, ScrollView, I18nManager } from "react-native";

import { useTranslation } from "react-i18next";

import { FadeInViewDelayed } from "@/components/ui/Animated";
import { adminStyles } from "@/styles/adminStyles";

const ROLES = [
  { key: "super_admin", label: "Super Admin" },
  { key: "manager", label: "Manager" },
  { key: "receptionist", label: "Receptionist" },
  { key: "maintenance", label: "Maintenance" },
  { key: "customer", label: "Customer" },
];

export default function AdminRolesScreen() {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? "row-reverse" as const : "row";

  return (
    <ScrollView style={adminStyles.screen} contentContainerStyle={adminStyles.scrollContent}>
      <Text style={adminStyles.sectionTitle}>{t("admin.roles")}</Text>
      <View style={adminStyles.card}>
        {ROLES.map((r, i) => (
          <FadeInViewDelayed key={r.key} delayMs={i * 40}>
            <View style={[adminStyles.listItem, { flexDirection: rowDir }, i === ROLES.length - 1 && adminStyles.listItemLast]}>
              <Text style={[adminStyles.filterChipText, { color: "#212121" }]}>{r.label}</Text>
              <Text style={adminStyles.statLabel}>{t("admin.user_count")}: —</Text>
            </View>
          </FadeInViewDelayed>
        ))}
      </View>
      <Text style={[adminStyles.statLabel, { marginTop: 16 }]}>Role management uses backend user roles. Permission matrix can be added when API is available.</Text>
    </ScrollView>
  );
}
