/**
 * Confirmation: success / failed state. Params: success, reference, error.
 * View Booking, Download Receipt, Retry, Contact Support. RTL, i18n.
 */
import React from "react";
import { View, Text, ScrollView, StyleSheet, I18nManager, Alert } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button } from "@/components/ui";
import { colors, spacing, typography } from "@/components/ui/theme";

export default function ConfirmationScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const params = useLocalSearchParams<{
    success?: string;
    reference?: string;
    error?: string;
  }>();

  const success = params.success === "true";
  const reference = params.reference ?? "—";
  const errorMessage = params.error ?? t("payment.failed");

  const handleDownloadReceipt = () => {
    router.push("/(tabs)/bookings");
    Alert.alert(
      t("booking.download_receipt"),
      t("booking.open_booking_for_receipt", { defaultValue: "Open a booking from your list to download the receipt." })
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {success ? (
        <>
          <View style={styles.iconWrap}>
            <MaterialCommunityIcons name="check-circle" size={72} color={colors.success} />
          </View>
          <Text style={styles.title}>{t("payment.success")}</Text>
          <Text style={styles.ref}>
            {t("booking.reference")}: {reference}
          </Text>
          <View style={[styles.actions, isRTL && styles.actionsRTL]}>
            <Button
              title={t("booking.view_booking")}
              onPress={() => router.push("/(tabs)/bookings")}
              variant="outline"
              className="flex-1"
            />
            <Button
              title={t("booking.download_receipt")}
              onPress={handleDownloadReceipt}
              variant="outline"
              size="sm"
              className="flex-1"
            />
          </View>
          <Button
            title={t("nav.rooms")}
            onPress={() => router.replace("/(tabs)/rooms")}
            className="mt-4 w-full"
          />
        </>
      ) : (
        <>
          <View style={styles.iconWrap}>
            <MaterialCommunityIcons name="close-circle" size={72} color={colors.error} />
          </View>
          <Text style={styles.title}>{t("payment.failed")}</Text>
          <Text style={styles.message}>{errorMessage}</Text>
          <View style={[styles.actions, isRTL && styles.actionsRTL]}>
            <Button
              title={t("common.retry")}
              onPress={() => router.back()}
              variant="primary"
              className="flex-1"
            />
            <Button
              title={t("contact.support")}
              onPress={() => router.push("/(tabs)/profile")}
              variant="outline"
              className="flex-1"
            />
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: spacing[6],
    justifyContent: "center",
    alignItems: "center",
  },
  iconWrap: { marginBottom: spacing[4] },
  title: {
    ...typography["2xl"],
    fontWeight: "700",
    marginBottom: spacing[2],
    textAlign: "center",
    color: colors.gray900,
  },
  ref: {
    ...typography.lg,
    fontWeight: "600",
    marginBottom: spacing[4],
    color: colors.gray700,
  },
  message: {
    ...typography.sm,
    color: colors.gray600,
    marginBottom: spacing[4],
    textAlign: "center",
  },
  actions: {
    flexDirection: "row",
    gap: spacing[3],
    width: "100%",
  },
  actionsRTL: { flexDirection: "row-reverse" },
});
