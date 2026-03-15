/**
 * Checkout: 4-step wizard (Summary → Guest → Payment → Confirmation via navigate).
 * Progress 1/4, 2/4, 3/4. RTL, i18n. Pay Now → createBooking + processPayment → confirmation.
 */
import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Image,
  I18nManager,
  TextInput,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, Input } from "@/components/ui";
import { getRoomById, createBooking } from "@/services/rooms.service";
import { processPayment } from "@/services/payment.service";
import { usePaymentStore } from "@/store/paymentStore";
import {
  guestInfoSchema,
  paymentCardSchema,
  billingSchema,
} from "@/validators/payment.validator";

const STEPS = 4;
const TAX_RATE = 0.1;
const SERVICE_FEE_RATE = 0.05;

export default function CheckoutScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const params = useLocalSearchParams<{
    roomId?: string;
    checkIn?: string;
    checkOut?: string;
    adults?: string;
    children?: string;
  }>();

  const roomId = params.roomId ?? "";
  const checkIn = params.checkIn ?? "";
  const checkOut = params.checkOut ?? "";
  const adults = parseInt(params.adults ?? "1", 10) || 1;
  const children = parseInt(params.children ?? "0", 10) || 0;

  const [step, setStep] = useState(0);
  const [promoCode, setPromoCode] = useState("");
  const [guestFullName, setGuestFullName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestIdPassport, setGuestIdPassport] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");
  const [termsAgree, setTermsAgree] = useState(false);
  const [paymentTermsAgree, setPaymentTermsAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const {
    paymentMethod,
    setPaymentMethod,
    cardDetails,
    setCardDetails,
    billingAddress,
    setBillingAddress,
    isProcessing,
    setProcessing,
    setPaymentStatus,
    resetPayment,
  } = usePaymentStore();

  const { data: room } = useQuery({
    queryKey: ["room", roomId],
    queryFn: () => getRoomById(roomId),
    enabled: !!roomId,
  });

  const nights = useMemo(() => {
    if (!checkIn || !checkOut) return 0;
    const a = new Date(checkIn).getTime();
    const b = new Date(checkOut).getTime();
    return Math.max(1, Math.ceil((b - a) / (1000 * 60 * 60 * 24)));
  }, [checkIn, checkOut]);

  const pricePerNight = parseFloat(String(room?.price_per_night ?? "0"), 10) || 0;
  const roomCharges = pricePerNight * nights;
  const taxes = Math.round(roomCharges * TAX_RATE);
  const serviceFee = Math.round(roomCharges * SERVICE_FEE_RATE);
  const total = roomCharges + taxes + serviceFee;

  const validateStep1 = () => true;
  const validateStep2 = () => {
    const result = guestInfoSchema.safeParse({
      fullName: guestFullName,
      email: guestEmail,
      phone: guestPhone,
      idPassport: guestIdPassport || undefined,
      specialRequests: specialRequests || undefined,
      termsAgree,
    });
    if (!result.success) {
      const e: Record<string, string> = {};
      result.error.issues.forEach((i) => {
        const path = i.path[0]?.toString() ?? "form";
        e[path] = t(i.message as string);
      });
      setErrors(e);
      return false;
    }
    setErrors({});
    return true;
  };
  const validateStep3 = () => {
    if (paymentMethod === "card") {
      const cardNum = cardDetails.number.replace(/\s/g, "");
      const resultCard = paymentCardSchema.safeParse({
        number: cardNum,
        expiry: cardDetails.expiry,
        cvv: cardDetails.cvv,
        name: cardDetails.name,
      });
      const resultBilling = billingSchema.safeParse(billingAddress);
      const err: Record<string, string> = {};
      if (!resultCard.success)
        resultCard.error.issues.forEach((i) => {
          err[i.path[0]?.toString() ?? "card"] = t(i.message as string);
        });
      if (!resultBilling.success)
        resultBilling.error.issues.forEach((i) => {
          err[i.path[0]?.toString() ?? "billing"] = t(i.message as string);
        });
      if (!paymentTermsAgree) err.terms = t("errors.terms_required");
      if (Object.keys(err).length) {
        setErrors(err);
        return false;
      }
    } else if (!paymentTermsAgree) {
      setErrors({ terms: t("errors.terms_required") });
      return false;
    }
    setErrors({});
    return true;
  };

  const next = () => {
    if (step === 0 && !validateStep1()) return;
    if (step === 1 && !validateStep2()) return;
    if (step === 2 && !validateStep3()) return;
    if (step < 2) setStep(step + 1);
  };

  const prev = () => {
    if (step > 0) setStep(step - 1);
    else router.back();
  };

  const handlePayNow = async () => {
    if (!validateStep3() || !roomId || !room) return;
    setProcessing(true);
    setErrors({});
    try {
      const bookingPayload = {
        room: Number(roomId) || room.id,
        check_in_date: checkIn,
        check_out_date: checkOut,
        adults,
        children: children || undefined,
        special_requests: specialRequests || undefined,
      };
      const { id, booking_reference } = await createBooking(bookingPayload);
      const paymentData = {
        amount: total,
        currency: "USD",
        paymentMethod,
        bookingReference: booking_reference,
      };
      const result = await processPayment(paymentData);
      if (result.success) {
        setPaymentStatus("success");
        resetPayment();
        router.replace({
          pathname: "/(booking)/confirmation",
          params: { success: "true", reference: result.reference ?? booking_reference },
        });
      } else {
        setPaymentStatus("failed", result.errorCode ?? "generic");
        const msg = result.errorCode ? t(`payment.${result.errorCode}`) : result.message;
        setErrors({ payment: msg });
      }
    } catch (e: any) {
      setPaymentStatus("failed");
      setErrors({ payment: e?.message ?? t("errors.server_error") });
    } finally {
      setProcessing(false);
    }
  };

  const roomImage = room?.images?.[0] ?? "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=400";

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={[styles.progressRow, isRTL && styles.progressRowRTL]}>
        <Text style={styles.progressText}>
          {t("common.step", { current: step + 1, total: STEPS })}
        </Text>
        <View style={[styles.dots, isRTL && styles.dotsRTL]}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.dot, i <= step && styles.dotActive]} />
          ))}
        </View>
      </View>

      {step === 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("booking.summary")}</Text>
          {room && (
            <>
              <View style={[styles.roomRow, isRTL && styles.roomRowRTL]}>
                <Image source={{ uri: roomImage }} style={styles.roomImage} />
                <View style={[styles.roomInfo, isRTL && styles.roomInfoRTL]}>
                  <Text style={styles.roomNumber}>{t("ui.room")} {room.room_number}</Text>
                  <Text style={styles.roomPrice}>${pricePerNight} / {t("rooms.per_night")}</Text>
                </View>
              </View>
              <Text style={styles.line}>{t("booking.check_in")}: {checkIn || "—"}</Text>
              <Text style={styles.line}>{t("booking.check_out")}: {checkOut || "—"}</Text>
              <Text style={styles.line}>{t("booking.nights")}: {nights}</Text>
              <Text style={styles.line}>{t("booking.guests")}: {adults} {t("booking.adults")}, {children} {t("booking.children")}</Text>
              <View style={styles.divider} />
              <Text style={styles.line}>{t("booking.room_charges")}: ${roomCharges}</Text>
              <Text style={styles.line}>{t("booking.taxes")}: ${taxes}</Text>
              <Text style={styles.line}>{t("booking.service_fee")}: ${serviceFee}</Text>
              <Text style={[styles.line, styles.totalLine]}>{t("booking.total")}: ${total}</Text>
            </>
          )}
          <Text style={styles.label}>{t("booking.promo_code")}</Text>
          <TextInput
            value={promoCode}
            onChangeText={setPromoCode}
            placeholder={t("booking.promo_code")}
            style={[styles.input, isRTL && styles.inputRTL]}
            placeholderTextColor="#9ca3af"
          />
        </View>
      )}

      {step === 1 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("booking.guest_info")}</Text>
          <Input
            label={t("auth.full_name")}
            value={guestFullName}
            onChangeText={setGuestFullName}
            error={errors.fullName}
            placeholder={t("auth.full_name_placeholder")}
          />
          <Input
            label={t("auth.email")}
            value={guestEmail}
            onChangeText={setGuestEmail}
            keyboardType="email-address"
            error={errors.email}
            placeholder={t("auth.email_placeholder")}
          />
          <Input
            label={t("auth.phone")}
            value={guestPhone}
            onChangeText={setGuestPhone}
            keyboardType="phone-pad"
            error={errors.phone}
            placeholder={t("auth.phone_placeholder")}
          />
          <Input
            label={t("booking.id_passport")}
            value={guestIdPassport}
            onChangeText={setGuestIdPassport}
            placeholder={t("booking.id_passport")}
          />
          <Text style={styles.label}>{t("booking.special_requests")}</Text>
          <TextInput
            value={specialRequests}
            onChangeText={setSpecialRequests}
            placeholder={t("booking.special_requests")}
            style={[styles.textArea, isRTL && styles.inputRTL]}
            placeholderTextColor="#9ca3af"
            multiline
          />
          <Pressable
            style={[styles.checkboxRow, isRTL && styles.checkboxRowRTL]}
            onPress={() => setTermsAgree(!termsAgree)}
          >
            <MaterialCommunityIcons
              name={termsAgree ? "checkbox-marked" : "checkbox-blank-outline"}
              size={24}
              color={termsAgree ? "#1e40af" : "#6b7280"}
            />
            <Text style={styles.checkboxLabel}>{t("booking.terms_agree")}</Text>
          </Pressable>
          <Text style={styles.cancelNote}>{t("booking.cancellation_policy")}</Text>
        </View>
      )}

      {step === 2 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("payment.title")}</Text>
          <Text style={styles.label}>{t("payment.method")}</Text>
          <View style={[styles.methodRow, isRTL && styles.methodRowRTL]}>
            {(["card", "paypal", "cash", "bank"] as const).map((method) => (
              <Pressable
                key={method}
                onPress={() => setPaymentMethod(method)}
                style={[styles.methodBtn, paymentMethod === method && styles.methodBtnActive]}
              >
                <MaterialCommunityIcons
                  name={method === "card" ? "credit-card" : method === "paypal" ? "cash" : method === "cash" ? "cash-multiple" : "bank"}
                  size={22}
                  color={paymentMethod === method ? "#fff" : "#374151"}
                />
                <Text style={[styles.methodLabel, paymentMethod === method && styles.methodLabelActive]}>
                  {t(`payment.${method}`)}
                </Text>
              </Pressable>
            ))}
          </View>

          {paymentMethod === "card" && (
            <>
              <Input
                label={t("payment.card_number")}
                value={cardDetails.number}
                onChangeText={(v) => setCardDetails({ number: v.replace(/\D/g, "").slice(0, 19) })}
                error={errors.number}
                keyboardType="numeric"
                placeholder="1234 5678 9012 3456"
              />
              <View style={[styles.row, isRTL && styles.rowRTL]}>
                <Input
                  label={t("payment.expiry")}
                  value={cardDetails.expiry}
                  onChangeText={(v) => setCardDetails({ expiry: v })}
                  error={errors.expiry}
                  placeholder="MM/YY"
                  containerClassName="flex-1"
                />
                <Input
                  label={t("payment.cvv")}
                  value={cardDetails.cvv}
                  onChangeText={(v) => setCardDetails({ cvv: v.replace(/\D/g, "").slice(0, 4) })}
                  error={errors.cvv}
                  keyboardType="numeric"
                  secureTextEntry
                  containerClassName="flex-1"
                />
              </View>
              <Input
                label={t("payment.cardholder_name")}
                value={cardDetails.name}
                onChangeText={(v) => setCardDetails({ name: v })}
                error={errors.name}
              />
              <Pressable
                style={[styles.checkboxRow, isRTL && styles.checkboxRowRTL]}
                onPress={() => setCardDetails({ saveCard: !cardDetails.saveCard })}
              >
                <MaterialCommunityIcons
                  name={cardDetails.saveCard ? "checkbox-marked" : "checkbox-blank-outline"}
                  size={24}
                  color={cardDetails.saveCard ? "#1e40af" : "#6b7280"}
                />
                <Text style={styles.checkboxLabel}>{t("payment.save_card")}</Text>
              </Pressable>
              <Text style={styles.label}>{t("payment.street_address")}</Text>
              <Input
                value={billingAddress.street}
                onChangeText={(v) => setBillingAddress({ street: v })}
                error={errors.street}
              />
              <View style={[styles.row, isRTL && styles.rowRTL]}>
                <Input
                  label={t("payment.city")}
                  value={billingAddress.city}
                  onChangeText={(v) => setBillingAddress({ city: v })}
                  error={errors.city}
                  containerClassName="flex-1"
                />
                <Input
                  label={t("payment.postal_code")}
                  value={billingAddress.postalCode}
                  onChangeText={(v) => setBillingAddress({ postalCode: v })}
                  error={errors.postalCode}
                  containerClassName="flex-1"
                />
              </View>
              <Input
                label={t("payment.country")}
                value={billingAddress.country}
                onChangeText={(v) => setBillingAddress({ country: v })}
                error={errors.country}
              />
            </>
          )}

          <View style={styles.secureNote}>
            <MaterialCommunityIcons name="lock" size={18} color="#1e40af" />
            <Text style={styles.secureText}>{t("payment.secure_payment")} • {t("payment.pci_compliance")}</Text>
          </View>
          <Text style={styles.secureSub}>{t("payment.no_card_stored")}</Text>

          <Pressable
            style={[styles.checkboxRow, isRTL && styles.checkboxRowRTL]}
            onPress={() => setPaymentTermsAgree(!paymentTermsAgree)}
          >
            <MaterialCommunityIcons
              name={paymentTermsAgree ? "checkbox-marked" : "checkbox-blank-outline"}
              size={24}
              color={paymentTermsAgree ? "#1e40af" : "#6b7280"}
            />
            <Text style={styles.checkboxLabel}>{t("payment.terms_agree")}</Text>
          </Pressable>
          {errors.payment && <Text style={styles.errorText}>{errors.payment}</Text>}
          {errors.terms && <Text style={styles.errorText}>{errors.terms}</Text>}

          <View style={styles.summaryBox}>
            <Text style={styles.summaryTitle}>{t("booking.summary")}</Text>
            <Text style={styles.line}>{t("ui.room")} {room?.room_number} • {checkIn} – {checkOut}</Text>
            <Text style={[styles.line, styles.totalLine]}>{t("booking.total")}: ${total}</Text>
          </View>
          <Button
            title={t("payment.pay_now")}
            onPress={handlePayNow}
            isLoading={isProcessing}
            disabled={isProcessing}
            className="w-full mt-4"
          />
        </View>
      )}

      {!isProcessing && step < 3 && (
        <View style={[styles.actions, isRTL && styles.actionsRTL]}>
          <Button title={t("common.back")} onPress={prev} variant="outline" size="md" />
          {step < 2 ? (
            <Button title={t("common.next")} onPress={next} size="md" />
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  progressRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 24 },
  progressRowRTL: { flexDirection: "row-reverse" },
  progressText: { fontSize: 14, color: "#6b7280", fontWeight: "600" },
  dots: { flexDirection: "row", gap: 8 },
  dotsRTL: { flexDirection: "row-reverse" },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#d1d5db" },
  dotActive: { backgroundColor: "#1e40af" },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#111827", marginBottom: 16 },
  roomRow: { flexDirection: "row", marginBottom: 12 },
  roomRowRTL: { flexDirection: "row-reverse" },
  roomImage: { width: 80, height: 60, borderRadius: 8 },
  roomInfo: { marginLeft: 12, justifyContent: "center" },
  roomInfoRTL: { marginLeft: 0, marginRight: 12 },
  roomNumber: { fontSize: 16, fontWeight: "600", color: "#111827" },
  roomPrice: { fontSize: 14, color: "#6b7280" },
  line: { fontSize: 14, color: "#374151", marginBottom: 4 },
  totalLine: { fontWeight: "700", fontSize: 16, color: "#111827", marginTop: 4 },
  divider: { height: 1, backgroundColor: "#e5e7eb", marginVertical: 12 },
  label: { fontSize: 14, fontWeight: "500", color: "#374151", marginBottom: 8 },
  input: { borderWidth: 1, borderColor: "#d1d5db", borderRadius: 8, padding: 12, fontSize: 16, color: "#111827" },
  inputRTL: { textAlign: "right" },
  textArea: { borderWidth: 1, borderColor: "#d1d5db", borderRadius: 8, padding: 12, fontSize: 16, color: "#111827", minHeight: 80 },
  checkboxRow: { flexDirection: "row", alignItems: "center", marginTop: 12 },
  checkboxRowRTL: { flexDirection: "row-reverse" },
  checkboxLabel: { marginLeft: 8, fontSize: 14, color: "#374151", flex: 1 },
  cancelNote: { fontSize: 12, color: "#6b7280", marginTop: 8 },
  methodRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  methodRowRTL: { flexDirection: "row-reverse" },
  methodBtn: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8, borderWidth: 2, borderColor: "#d1d5db", alignItems: "center", minWidth: 80 },
  methodBtnActive: { borderColor: "#1e40af", backgroundColor: "#1e40af" },
  methodLabel: { fontSize: 12, color: "#374151", marginTop: 4 },
  methodLabelActive: { color: "#fff" },
  row: { flexDirection: "row", gap: 12 },
  rowRTL: { flexDirection: "row-reverse" },
  secureNote: { flexDirection: "row", alignItems: "center", marginTop: 16, gap: 8 },
  secureText: { fontSize: 12, color: "#1e40af", fontWeight: "500" },
  secureSub: { fontSize: 11, color: "#6b7280", marginTop: 4 },
  summaryBox: { marginTop: 16, padding: 16, backgroundColor: "#f3f4f6", borderRadius: 12 },
  summaryTitle: { fontSize: 16, fontWeight: "600", marginBottom: 8, color: "#111827" },
  errorText: { fontSize: 14, color: "#d32f2f", marginTop: 8 },
  actions: { flexDirection: "row", gap: 16, justifyContent: "center", marginTop: 24 },
  actionsRTL: { flexDirection: "row-reverse" },
});
