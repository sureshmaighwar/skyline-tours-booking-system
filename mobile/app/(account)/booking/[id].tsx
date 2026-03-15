/**
 * Booking detail: full info, room details, guest, dates, price, cancellation policy.
 * Actions: Cancel (with confirm), Download invoice, Contact property.
 * RTL, i18n.
 */
import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Alert,
  I18nManager,
  ActivityIndicator,
} from "react-native";
import { useTranslation } from "react-i18next";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, Modal } from "@/components/ui";
import { getBookingById, getBookingInvoice } from "@/services/bookings.service";
import { cancelBooking } from "@/services/bookings.service";
import { colors } from "@/components/ui/theme";
import { format } from "date-fns";

export default function BookingDetailScreen() {
  const { id, cancel: cancelParam } = useLocalSearchParams<{ id: string; cancel?: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const [showCancelModal, setShowCancelModal] = useState(cancelParam === "1");
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const queryClient = useQueryClient();

  const handleDownloadInvoice = async () => {
    if (!id) return;
    setInvoiceLoading(true);
    try {
      const inv = await getBookingInvoice(id);
      const message = [
        `${t("booking.reference")}: ${inv.booking_reference}`,
        `${t("booking.check_in")}: ${inv.check_in_date}`,
        `${t("booking.check_out")}: ${inv.check_out_date}`,
        `${t("ui.room")}: ${inv.room_number}`,
        `${t("booking.guests", { defaultValue: "Guests" })}: ${inv.guest_count}`,
        `${t("booking.total")}: $${inv.total_price}`,
      ].join("\n");
      Alert.alert(t("booking.download_invoice"), message);
    } catch (e: any) {
      Alert.alert(t("common.error"), e?.message ?? t("errors.server_error"));
    } finally {
      setInvoiceLoading(false);
    }
  };

  const { data: booking, isLoading, error } = useQuery({
    queryKey: ["booking", id],
    queryFn: () => getBookingById(id!),
    enabled: !!id,
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelBooking(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["booking", id] });
      setShowCancelModal(false);
      Alert.alert(t("common.success"), t("booking.cancellation_policy"));
      router.back();
    },
    onError: (e: any) => {
      Alert.alert(t("common.error"), e?.message ?? t("errors.server_error"));
    },
  });

  const isRTL = I18nManager.isRTL;
  const rowClass = isRTL ? "flex-row-reverse" : "flex-row";

  if (!id) {
    return (
      <View className="flex-1 justify-center items-center">
        <Text className="text-gray-500">{t("errors.not_found")}</Text>
        <Button title={t("common.back")} onPress={() => router.back()} className="mt-4" />
      </View>
    );
  }

  if (isLoading || !booking) {
    return (
      <View className="flex-1 justify-center items-center">
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View className="flex-1 justify-center items-center px-6">
        <Text className="text-gray-700 mb-4">{t("errors.not_found")}</Text>
        <Button title={t("common.retry")} onPress={() => router.back()} />
      </View>
    );
  }

  const checkIn = booking.check_in_date
    ? format(new Date(booking.check_in_date), "MMM d, yyyy")
    : "—";
  const checkOut = booking.check_out_date
    ? format(new Date(booking.check_out_date), "MMM d, yyyy")
    : "—";
  const roomDisplay =
    typeof booking.room === "object" && (booking.room as any)?.room_number
      ? `${t("ui.room")} ${(booking.room as any).room_number}`
      : `${t("ui.room")} #${booking.room}`;

  return (
    <>
      <ScrollView
        className="flex-1 bg-gray-50"
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      >
        <View className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
          <View className={`${rowClass} items-center justify-between mb-3`}>
            <Text className="text-sm font-semibold text-gray-600">
              {t("booking.reference")}
            </Text>
            <Text className="text-base font-bold text-primary">
              #{booking.booking_reference}
            </Text>
          </View>
          <Text className="text-lg font-semibold text-gray-900 mb-3">{roomDisplay}</Text>
          <View className={`${rowClass} justify-between mb-2`}>
            <Text className="text-gray-600">{t("booking.check_in")}</Text>
            <Text className="font-medium">{checkIn}</Text>
          </View>
          <View className={`${rowClass} justify-between mb-2`}>
            <Text className="text-gray-600">{t("booking.check_out")}</Text>
            <Text className="font-medium">{checkOut}</Text>
          </View>
          <View className={`${rowClass} justify-between mt-3 pt-3 border-t border-gray-200`}>
            <Text className="text-gray-600">{t("booking.total")}</Text>
            <Text className="text-lg font-bold text-primary">${booking.total_price}</Text>
          </View>
          <View className="mt-3">
            <Text className="text-sm text-gray-500">
              {t("ui.payment")}: {booking.payment_status}
            </Text>
            <Text className="text-sm text-gray-500">
              Status: {booking.booking_status}
            </Text>
          </View>
        </View>

        <View className={`${rowClass} flex-wrap gap-2`}>
          {(booking.booking_status || "").toLowerCase() !== "cancelled" && (
            <Button
              title={t("booking.cancel")}
              variant="danger"
              size="sm"
              onPress={() => setShowCancelModal(true)}
            />
          )}
          <Button
            title={t("booking.download_invoice")}
            variant="outline"
            size="sm"
            onPress={handleDownloadInvoice}
            isLoading={invoiceLoading}
          />
          <Button
            title={t("contact.support")}
            variant="outline"
            size="sm"
            onPress={() => router.push("/(tabs)/profile")}
          />
        </View>
      </ScrollView>

      <Modal
        visible={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        title={t("booking.cancel")}
      >
        <Text className="text-gray-700 mb-4">
          {t("booking.cancellation_policy")}
        </Text>
        <Button
          title={t("common.confirm")}
          variant="danger"
          onPress={() => cancelMutation.mutate()}
          isLoading={cancelMutation.isPending}
          className="mb-2"
        />
        <Button
          title={t("common.cancel")}
          variant="outline"
          onPress={() => setShowCancelModal(false)}
        />
      </Modal>
    </>
  );
}
