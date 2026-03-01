/**
 * Profile: user info display, edit profile button, settings list, logout button.
 */
import React from "react";
import { View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Button, Avatar } from "@/components/ui";
import { useAuthStore } from "@/store/authStore";
import type { AuthState } from "@shared/store";
import { colors, spacing, typography } from "@/components/ui/theme";

export default function ProfileScreen() {
  const router = useRouter();
  const user = useAuthStore((s: AuthState) => s.user);
  const logout = useAuthStore((s: AuthState) => s.logout);

  const handleLogout = () => {
    logout();
    router.replace("/(auth)/login");
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Avatar name={user?.name ?? user?.email} size="xl" />
        <Text style={styles.name}>{user?.name ?? "Guest"}</Text>
        <Text style={styles.email}>{user?.email ?? "—"}</Text>
      </View>

      <Button title="Edit profile" onPress={() => {}} variant="outline" style={styles.btn} />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Settings</Text>
        <Pressable style={styles.settingRow}>
          <Text style={styles.settingLabel}>Notifications</Text>
          <Text style={styles.settingValue}>On</Text>
        </Pressable>
        <Pressable style={styles.settingRow}>
          <Text style={styles.settingLabel}>Language</Text>
          <Text style={styles.settingValue}>English</Text>
        </Pressable>
        <Pressable style={styles.settingRow}>
          <Text style={styles.settingLabel}>Privacy</Text>
          <Text style={styles.settingValue}>›</Text>
        </Pressable>
      </View>

      <Button title="Sign out" onPress={handleLogout} variant="danger" style={styles.btn} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing[4], paddingBottom: spacing[8] },
  header: { alignItems: "center", marginBottom: spacing[6] },
  name: { ...typography.xl, fontWeight: "700", marginTop: spacing[3], color: colors.gray900 },
  email: { ...typography.sm, color: colors.gray600, marginTop: spacing[1] },
  btn: { marginBottom: spacing[4] },
  section: { marginBottom: spacing[4] },
  sectionTitle: { ...typography.sm, fontWeight: "600", color: colors.gray700, marginBottom: spacing[2] },
  settingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.gray200,
    borderRadius: 8,
    marginBottom: spacing[1],
  },
  settingLabel: { ...typography.base, color: colors.gray900 },
  settingValue: { ...typography.sm, color: colors.gray500 },
});
