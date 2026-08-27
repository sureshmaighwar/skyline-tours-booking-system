/**
 * Admin Roles & Permissions: list roles (static). Styled with adminStyles.
 */
import React from "react";

import { View, Text, ScrollView, I18nManager } from "react-native";

import { useTranslation } from "react-i18next";

import { FadeInViewDelayed } from "@/components/ui/Animated";
import { adminStyles } from "@/styles/adminStyles";

const ROLES: { key: string; labelKey: string }[] = [
  { key: "super_admin", labelKey: "admin.role_super_admin" },
  { key: "manager", labelKey: "admin.role_manager" },
  { key: "receptionist", labelKey: "admin.role_receptionist" },
  { key: "maintenance", labelKey: "admin.role_maintenance" },
  { key: "customer", labelKey: "admin.role_customer" },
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
              <Text style={[adminStyles.filterChipText, { color: "#212121" }]}>{t(r.labelKey)}</Text>
              <Text style={adminStyles.statLabel}>{t("admin.user_count")}: —</Text>
            </View>
          </FadeInViewDelayed>
        ))}
      </View>
      <Text style={[adminStyles.statLabel, { marginTop: 16 }]}>{t("admin.roles_api_note")}</Text>
    </ScrollView>
  );
}
