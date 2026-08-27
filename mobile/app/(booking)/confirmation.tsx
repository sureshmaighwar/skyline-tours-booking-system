/**
 * Confirmation: success / failed state. Params: success, reference, error.
 * View Booking, Download Receipt, Retry, Contact Support. RTL, i18n.
 */
import React, { useState } from "react";

import { View, Text, StyleSheet, I18nManager, Platform, Pressable } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { GuestHero, GuestSurface } from "@/components/guest";
import { GuestAppShell } from "@/components/layout/GuestAppShell";
import { Button, MessageDialog } from "@/components/ui";
import { colors, shadows, spacing, surfaces, typography } from "@/components/ui/theme";
import { trackEvent } from "@/utils/analytics";

export default function ConfirmationScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const [receiptDialogOpen, setReceiptDialogOpen] = useState(false);
  const params = useLocalSearchParams<{
    success?: string;
    reference?: string;
    error?: string;
    room?: string;
    email?: string;
    guestName?: string;
    bookingReference?: string;
  }>();

  const success = params.success === "true";
  const reference = params.reference ?? "—";
  const errorMessage = params.error ?? t("payment.failed");
  const room = params.room ?? "—";
  const guestEmail = params.email ?? "—";
  const guestName = params.guestName ?? "Guest";

  const handleDownloadReceipt = () => {
    setReceiptDialogOpen(true);
  };

  const crumbs = [
    { label: t("rooms.breadcrumb_home"), href: "/(tabs)" },
    { label: t("booking.confirmation_title", { defaultValue: "Confirmation" }) },
  ];

  return (
    <>
    <GuestAppShell scrollMode="shell" showBack backHref="/(tabs)/rooms" breadcrumbs={crumbs}>
    <View style={styles.container}>
      <GuestHero
        compact
        title={success ? t("payment.success") : t("payment.failed")}
        subtitle={success ? t("booking.email_confirmation_sent") : errorMessage}
      />
      {success ? (
        <GuestSurface style={styles.resultCard} padding={6}>
          <View style={styles.successRibbon} />
          <View style={styles.iconWrap}>
            <MaterialCommunityIcons name="check-decagram" size={72} color={colors.success} />
          </View>
          <Text style={styles.ref}>
            {t("booking.reference")}: {reference}
          </Text>
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>{t("booking.guest_name_label")}: {guestName}</Text>
            <Text style={styles.infoText}>{t("auth.email")}: {guestEmail}</Text>
            <Text style={styles.infoText}>{t("ui.room")}: {room}</Text>
            <Text style={styles.infoHint}>{t("booking.checkin_instruction")}</Text>
          </View>
          <View style={[styles.policyLinks, isRTL && styles.actionsRTL]}>
            <Text style={styles.policyLinksNote}>{t("policies.cta.confirmation_note")}</Text>
            <Pressable onPress={() => router.push("/(tabs)/policies/terms")}>
              <Text style={styles.policyLinksLink}>{t("policies.cta.view_terms")}</Text>
            </Pressable>
            <Text style={styles.policyLinksNote}> · </Text>
            <Pressable onPress={() => router.push("/(tabs)/policies/privacy")}>
              <Text style={styles.policyLinksLink}>{t("policies.cta.view_privacy")}</Text>
            </Pressable>
          </View>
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
          <Button
            title={t("booking.create_account_manage")}
            onPress={() => {
              trackEvent("guest_create_account_clicked", {
                reservation_reference: reference,
                guest_email: guestEmail,
              });
              router.push({
                pathname: "/(auth)/register",
                params: {
                  email: guestEmail,
                  reservationReference: reference,
                  bookingReference: reference,
                  guestEmail,
                },
              });
            }}
            variant="outline"
            className="mt-3 w-full"
          />
        </GuestSurface>
      ) : (
        <GuestSurface style={styles.resultCard} padding={6}>
          <View style={styles.errorRibbon} />
          <View style={styles.iconWrap}>
            <MaterialCommunityIcons name="close-circle" size={72} color={colors.error} />
          </View>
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
        </GuestSurface>
      )}
    </View>
    </GuestAppShell>

    <MessageDialog
      visible={receiptDialogOpen}
      title={t("booking.download_receipt")}
      message={t("booking.open_booking_for_receipt", {
        defaultValue: "Open a booking from your list to download the receipt.",
      })}
      variant="info"
      buttonLabel={t("booking.view_booking")}
      onDismiss={() => {
        setReceiptDialogOpen(false);
        router.push("/(tabs)/bookings");
      }}
    />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: spacing[6],
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: surfaces.page,
  },
  resultCard: {
    width: "100%",
    maxWidth: 440,
    marginTop: spacing[4],
    overflow: "hidden",
  },
  successRibbon: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: colors.success,
  },
  errorRibbon: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: colors.error,
  },
  iconWrap: { marginBottom: spacing[4], alignItems: "center" },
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
  infoBox: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: spacing[3],
    marginBottom: spacing[4],
  },
  infoText: { ...typography.sm, color: colors.gray700, marginBottom: 2 },
  infoHint: { ...typography.xs, color: colors.gray600, marginTop: 6 },
  policyLinks: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginBottom: spacing[4],
  },
  policyLinksNote: { ...typography.sm, color: colors.gray600 },
  policyLinksLink: { ...typography.sm, fontWeight: "600", color: colors.primary, textDecorationLine: "underline" },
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
