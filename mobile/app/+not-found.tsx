/**
 * 404 Not Found screen with back button.
 */
import { View, Text, StyleSheet } from "react-native";

import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui";
import { colors, spacing, typography } from "@/components/ui/theme";

export default function NotFoundScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      <Text style={styles.code}>404</Text>
      <Text style={styles.title}>{t("not_found.title")}</Text>
      <Text style={styles.message}>{t("not_found.message")}</Text>
      <Button title={t("not_found.go_back")} onPress={() => router.back()} variant="outline" style={styles.btn} />
      <Button title={t("not_found.home")} onPress={() => router.replace("/(tabs)")} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing[6],
  },
  code: { ...typography["3xl"], fontWeight: "800", color: colors.gray300, marginBottom: spacing[2] },
  title: { ...typography.xl, fontWeight: "600", marginBottom: spacing[2], color: colors.gray900 },
  message: { ...typography.sm, color: colors.gray600, textAlign: "center", marginBottom: spacing[6] },
  btn: { marginBottom: spacing[3] },
});
