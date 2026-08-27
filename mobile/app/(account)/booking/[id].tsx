/**
 * Booking detail: full info, room details, guest, dates, price, cancellation policy.
 * Actions: Cancel (with confirm), Download invoice, Contact property.
 * RTL, i18n.
 */
import React, { useState, useRef } from "react";

import {
  View,
  Text,
  ScrollView,
  I18nManager,
  ActivityIndicator,
} from "react-native";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Button, Modal, MessageDialog, type MessageDialogVariant } from "@/components/ui";
import { colors } from "@/components/ui/theme";
import {
  getReservationInvoice,
  reservationsService,
} from "@/services/reservations.service";
import type { ReservationWithRoom, Room } from "@/lib/types";
import {
  reservationLifecycleStatus,
  reservationPaymentUiStatus,
  reservationReferenceFromId,
} from "@/utils/reservationDisplay";
import { formatCurrency } from "@/utils/currency";
import { getPublicRoomTitle } from "@/utils/roomDisplay";

export default function BookingDetailScreen() {
  const { id, cancel: cancelParam } = useLocalSearchParams<{ id: string; cancel?: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const [showCancelModal, setShowCancelModal] = useState(cancelParam === "1");
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [messageDialog, setMessageDialog] = useState<{
    visible: boolean;
    title: string;
    message: string;
    variant: MessageDialogVariant;
  }>({ visible: false, title: "", message: "", variant: "info" });
  const afterMessageCloseRef = useRef<(() => void) | undefined>();
  const queryClient = useQueryClient();

  const dismissMessageDialog = () => {
    setMessageDialog((d) => ({ ...d, visible: false }));
    const fn = afterMessageCloseRef.current;
    afterMessageCloseRef.current = undefined;
    fn?.();
  };

  const handleDownloadInvoice = async () => {
    if (!id) return;
    setInvoiceLoading(true);
    try {
      const inv = await getReservationInvoice(id);
      const message = [
        `${t("booking.reference")}: ${inv.reservation_reference}`,
        `${t("booking.check_in")}: ${inv.check_in}`,
        `${t("booking.check_out")}: ${inv.check_out}`,
        `${t("ui.room")}: ${getPublicRoomTitle({
          room_name: reservation?.room_name,
          room_number: reservation?.room_number ?? "",
        })}`,
        `${t("booking.total")}: ${formatCurrency(inv.total_payment)}`,
        `${t("booking.nights", { defaultValue: "Nights" })}: ${inv.nights}`,
      ].join("\n");
      setMessageDialog({
        visible: true,
        title: t("booking.download_invoice"),
        message,
        variant: "info",
      });
    } catch (e: any) {
      setMessageDialog({
        visible: true,
        title: t("common.error"),
        message: e?.message ?? t("errors.server_error"),
        variant: "error",
      });
    } finally {
      setInvoiceLoading(false);
    }
  };

  const { data: reservation, isLoading, error } = useQuery<ReservationWithRoom>({
    queryKey: ["reservation", id],
    queryFn: () => reservationsService.getById(id!),
    enabled: !!id,
    retry: 1,
  });

  const cancelMutation = useMutation({
    mutationFn: () => reservationsService.cancel(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reservations"] });
      queryClient.invalidateQueries({ queryKey: ["reservation", id] });
      setShowCancelModal(false);
      afterMessageCloseRef.current = () => router.back();
      setMessageDialog({
        visible: true,
        title: t("common.success"),
        message: t("booking.cancellation_policy"),
        variant: "success",
      });
    },
    onError: (e: any) => {
      setMessageDialog({
        visible: true,
        title: t("common.error"),
        message: e?.message ?? t("errors.server_error"),
        variant: "error",
      });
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

  if (isLoading || !reservation) {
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

  const checkIn = reservation.check_in
    ? format(new Date(reservation.check_in), "MMM d, yyyy")
    : "—";
  const checkOut = reservation.check_out
    ? format(new Date(reservation.check_out), "MMM d, yyyy")
    : "—";
  const roomRef = reservation.room;
  const roomObj =
    typeof roomRef === "object" && roomRef !== null ? (roomRef as Room) : undefined;
  const roomDisplay = getPublicRoomTitle({
    room_name: reservation.room_name ?? roomObj?.room_name,
    room_number: reservation.room_number ?? "",
    room_type: roomObj?.room_type,
    room_type_name: roomObj?.room_type_name,
    display_name: (roomObj as Room & { display_name?: string })?.display_name,
  });
  const refLabel = reservationReferenceFromId(reservation.id);
  const lifecycle = reservationLifecycleStatus(reservation);
  const payUi = reservationPaymentUiStatus(reservation);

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
            <Text className="text-base font-bold text-primary">#{refLabel}</Text>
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
            <Text className="text-lg font-bold text-primary">
              {formatCurrency(String(reservation.total_payment))}
            </Text>
          </View>
          <View className="mt-3">
            <Text className="text-sm text-gray-500">
              {t("ui.payment")}: {payUi}
            </Text>
            <Text className="text-sm text-gray-500">{t("bookings.status_line", { status: lifecycle })}</Text>
          </View>
          {reservation.ota_source ? (
            <View className="mt-4 pt-4 border-t border-gray-200">
              <Text className="text-xs font-semibold text-gray-500 uppercase mb-1">
                {t("ota.booked_via")}
              </Text>
              <Text className="text-sm text-gray-800">
                {reservation.ota_source === "booking.com" ? "Booking.com" : reservation.ota_source}
                {reservation.ota_reservation_id
                  ? ` · ${t("ota.ref")}: ${reservation.ota_reservation_id}`
                  : ""}
              </Text>
              {reservation.ota_room_label ? (
                <Text className="text-xs text-gray-600 mt-1" numberOfLines={3}>
                  {reservation.ota_room_label}
                </Text>
              ) : null}
              {reservation.ota_property_name ? (
                <Text className="text-xs text-gray-500 mt-1">{reservation.ota_property_name}</Text>
              ) : null}
            </View>
          ) : null}
        </View>

        <View className={`${rowClass} flex-wrap gap-2`}>
          {lifecycle !== "cancelled" && (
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

      <MessageDialog
        visible={messageDialog.visible}
        title={messageDialog.title}
        message={messageDialog.message}
        variant={messageDialog.variant}
        onDismiss={dismissMessageDialog}
      />
    </>
  );
}
