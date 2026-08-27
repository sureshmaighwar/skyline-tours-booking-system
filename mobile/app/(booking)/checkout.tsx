/**
 * Checkout: 4-step wizard — Guest → Summary → Payment → Confirmation (inline).
 * Sticky progress, fixed bottom CTA, RTL/i18n, blur validation, animations.
 */
import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Image,
  I18nManager,
  TextInput,
  Platform,
  Share,
  ActivityIndicator,
  Animated as RNAnimated,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { z } from "zod";

import { CheckoutOrderSummary, CheckoutProgress } from "@/components/checkout";
import { GuestSurface } from "@/components/guest";
import { GuestAppShell } from "@/components/layout/GuestAppShell";
import { Input, PhoneInput } from "@/components/ui";
import {
  SlideLeftView,
  ScaleInView,
  AnimatedButton,
  FadeInViewDelayed,
} from "@/components/ui/Animated";
import { colors, shadows, radius, surfaces } from "@/components/ui/theme";
import { useCheckoutPricing } from "@/hooks/useCheckoutPricing";
import { COUNTRIES, DEFAULT_COUNTRY } from "@/data/countries";
import { reservationsService } from "@/services/reservations.service";
import { processPayment } from "@/services/payment.service";
import { getRoomById } from "@/services/rooms.service";
import type { RoomDetail } from "@/services/rooms.service";
import { useAuthStore } from "@/store/authStore";
import { usePaymentStore } from "@/store/paymentStore";
import { trackEvent } from "@/utils/analytics";
import { APP_CURRENCY_CODE, formatCurrency } from "@/utils/currency";
import { resolveErrorMessageForDisplay } from "@/utils/errorHandler";
import { resolveApiAssetUrl } from "@/utils/mediaUrl";
import { isValidRoomLookupId } from "@/utils/roomId";
import { getPublicRoomTitle, getPublicRoomTypeLabel } from "@/utils/roomDisplay";
import {
  guestInfoSchema,
  paymentCardSchema,
  billingSchema,
  getCardType,
} from "@/validators/payment.validator";

const STEPS = 4;
const GUEST_INFO_STORAGE_KEY = "stayline_guest_checkout_info";

const PAYMENT_METHODS_UI = ["card", "paypal", "cash"] as const;

type PaymentMethodUi = (typeof PAYMENT_METHODS_UI)[number];

function splitStoredPhone(full: string): { dial: string; national: string } {
  const trimmed = (full || "").trim();
  if (!trimmed) return { dial: DEFAULT_COUNTRY.dialCode, national: "" };
  const sorted = [...COUNTRIES].sort((a, b) => b.dialCode.length - a.dialCode.length);
  for (const c of sorted) {
    if (trimmed.startsWith(c.dialCode)) {
      return { dial: c.dialCode, national: trimmed.slice(c.dialCode.length).replace(/\D/g, "") };
    }
  }
  return { dial: DEFAULT_COUNTRY.dialCode, national: trimmed.replace(/\D/g, "") };
}

/** Local calendar date from `YYYY-MM-DD` (avoids UTC-only parsing quirks). */
function parseLocalYmd(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(y, mo, d);
  if (Number.isNaN(dt.getTime())) return null;
  if (dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d) return null;
  return dt;
}

function startOfTodayLocal(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

function roomTypeLabel(room: RoomDetail | undefined): string {
  return getPublicRoomTypeLabel(room ?? {}) || "—";
}

function cardBrandIcon(t: ReturnType<typeof getCardType>): keyof typeof MaterialCommunityIcons.glyphMap {
  if (t === "visa") return "credit-card";
  if (t === "mastercard") return "credit-card-outline";
  if (t === "amex") return "credit-card-multiple";
  return "credit-card-outline";
}

export default function CheckoutScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isRTL = I18nManager.isRTL;
  const params = useLocalSearchParams<{
    roomId?: string;
    checkIn?: string;
    checkOut?: string;
    adults?: string;
    children?: string;
    returnTo?: string;
  }>();

  const roomId = params.roomId ?? "";
  const roomIdOk = isValidRoomLookupId(roomId);
  const checkIn = params.checkIn ?? "";
  const checkOut = params.checkOut ?? "";
  const adults = parseInt(params.adults ?? "1", 10) || 1;
  const children = parseInt(params.children ?? "0", 10) || 0;

  const [step, setStep] = useState(0);
  const [checkoutMode, setCheckoutMode] = useState<"guest" | "account">("guest");
  const [promoCode, setPromoCode] = useState("");
  const [promoDiscountPercent, setPromoDiscountPercent] = useState(0);
  const [promoMessage, setPromoMessage] = useState<"ok" | "bad" | null>(null);
  const [guestFullName, setGuestFullName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [phoneDial, setPhoneDial] = useState(DEFAULT_COUNTRY.dialCode);
  const [phoneNational, setPhoneNational] = useState("");
  const [guestIdPassport, setGuestIdPassport] = useState("");
  const [guestAddress, setGuestAddress] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");
  const [termsAgree, setTermsAgree] = useState(false);
  const [newsletterSubscription, setNewsletterSubscription] = useState(true);
  const [paymentTermsAgree, setPaymentTermsAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [policyExpanded, setPolicyExpanded] = useState(false);
  const [successPayload, setSuccessPayload] = useState<{
    reservationRef: string;
    paymentRef?: string;
    roomTitle: string;
    email: string;
    guestName: string;
    total: number;
    isGuest: boolean;
  } | null>(null);

  const shakeX = useRef(new RNAnimated.Value(0)).current;
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const isAuthenticated = !!token;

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

  const fullPhone = `${phoneDial}${phoneNational.replace(/\D/g, "")}`;

  const checkoutDateIssue = useMemo((): "none" | "format" | "order" | "past" => {
    const ciStr = checkIn.trim();
    const coStr = checkOut.trim();
    if (!ciStr || !coStr) return "format";
    const ci = parseLocalYmd(ciStr);
    const co = parseLocalYmd(coStr);
    if (!ci || !co) return "format";
    if (co.getTime() <= ci.getTime()) return "order";
    const today = startOfTodayLocal();
    if (ci.getTime() < today.getTime()) return "past";
    return "none";
  }, [checkIn, checkOut]);

  const patchError = useCallback((field: string, msg?: string) => {
    setErrors((prev) => {
      const next = { ...prev };
      if (msg) next[field] = msg;
      else delete next[field];
      return next;
    });
  }, []);

  const runShake = useCallback(() => {
    shakeX.setValue(0);
    RNAnimated.sequence([
      RNAnimated.timing(shakeX, { toValue: 8, duration: 40, useNativeDriver: true }),
      RNAnimated.timing(shakeX, { toValue: -8, duration: 40, useNativeDriver: true }),
      RNAnimated.timing(shakeX, { toValue: 6, duration: 40, useNativeDriver: true }),
      RNAnimated.timing(shakeX, { toValue: 0, duration: 40, useNativeDriver: true }),
    ]).start();
  }, [shakeX]);

  useEffect(() => {
    if (isAuthenticated) setCheckoutMode("account");
  }, [isAuthenticated]);

  useEffect(() => {
    if (paymentMethod === "bank" || !PAYMENT_METHODS_UI.includes(paymentMethod as PaymentMethodUi)) {
      setPaymentMethod("card");
    }
  }, [paymentMethod, setPaymentMethod]);

  const { data: room, isLoading: roomLoading } = useQuery({
    queryKey: ["room", "checkout", roomId],
    queryFn: () => {
      if (!isValidRoomLookupId(roomId)) {
        return Promise.reject(new Error("INVALID_ROOM_ID"));
      }
      return getRoomById(roomId);
    },
    enabled: !!roomId && roomIdOk,
  });

  useEffect(() => {
    AsyncStorage.getItem(GUEST_INFO_STORAGE_KEY).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as {
          fullName?: string;
          email?: string;
          phone?: string;
          address?: string;
          newsletterSubscription?: boolean;
        };
        if (parsed.fullName) setGuestFullName(parsed.fullName);
        if (parsed.email) setGuestEmail(parsed.email);
        if (parsed.phone) {
          const sp = splitStoredPhone(parsed.phone);
          setPhoneDial(sp.dial);
          setPhoneNational(sp.national);
        }
        if (parsed.address) setGuestAddress(parsed.address);
        if (typeof parsed.newsletterSubscription === "boolean") {
          setNewsletterSubscription(parsed.newsletterSubscription);
        }
      } catch {
        /* ignore: corrupted local draft */
      }
    });
  }, []);

  useEffect(() => {
    trackEvent("checkout_step_view", {
      step: step + 1,
      mode: checkoutMode,
      authenticated: isAuthenticated,
    });
  }, [step, checkoutMode, isAuthenticated]);

  useEffect(() => {
    if (errors.payment) runShake();
  }, [errors.payment, runShake]);

  const pricePerNight = parseFloat(String(room?.price_per_night ?? "0")) || 0;
  const { nights, roomCharges, taxes, serviceFee, discountAmount, total } = useCheckoutPricing({
    pricePerNight,
    checkIn,
    checkOut,
    promoDiscountPercent,
    serviceFeeAsPercent: true,
  });

  const guestPayloadParsed = useMemo(
    () =>
      guestInfoSchema.safeParse({
        fullName: guestFullName.trim(),
        email: guestEmail.trim(),
        phone: fullPhone,
        idPassport: guestIdPassport.trim(),
        specialRequests: specialRequests || undefined,
        termsAgree,
      }),
    [guestFullName, guestEmail, fullPhone, guestIdPassport, specialRequests, termsAgree]
  );

  const validateStep0 = useCallback(() => {
    if (isAuthenticated && checkoutMode === "account") {
      setErrors({});
      return true;
    }
    if (!guestPayloadParsed.success) {
      const e: Record<string, string> = {};
      guestPayloadParsed.error.issues.forEach((i) => {
        const path = i.path[0]?.toString() ?? "form";
        e[path] = t(i.message as string);
      });
      setErrors(e);
      return false;
    }
    setErrors({});
    return true;
  }, [isAuthenticated, checkoutMode, guestPayloadParsed, t]);

  const canProceedStep0 = isAuthenticated && checkoutMode === "account" ? true : guestPayloadParsed.success;

  const validateStep2 = useCallback(() => {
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
  }, [paymentMethod, cardDetails, billingAddress, paymentTermsAgree, t]);

  const onBlurField = useCallback(
    (field: string) => {
      setTouched((prev) => ({ ...prev, [field]: true }));
      if (field === "fullName") {
        const r = z.string().min(2).safeParse(guestFullName.trim());
        patchError("fullName", r.success ? undefined : t("errors.full_name_min"));
      }
      if (field === "email") {
        const r = z.string().email().safeParse(guestEmail.trim());
        patchError("email", r.success ? undefined : t("errors.invalid_email"));
      }
      if (field === "phone") {
        const r = guestInfoSchema.shape.phone.safeParse(fullPhone);
        patchError("phone", r.success ? undefined : t("errors.phone_invalid"));
      }
    },
    [guestFullName, guestEmail, fullPhone, patchError, t]
  );

  const applyPromo = () => {
    const code = promoCode.trim().toUpperCase();
    if (code === "SAVE10" || code === "WELCOME10") {
      setPromoDiscountPercent(10);
      setPromoMessage("ok");
    } else if (code) {
      setPromoDiscountPercent(0);
      setPromoMessage("bad");
    } else {
      setPromoDiscountPercent(0);
      setPromoMessage(null);
    }
  };

  const goNext = () => {
    if (step === 0 && !validateStep0()) return;
    if ((step === 0 || step === 1) && checkoutDateIssue !== "none") {
      runShake();
      return;
    }
    if (step === 1 && (!roomIdOk || !room)) return;
    if (step < STEPS - 2) setStep((s) => s + 1);
  };

  const goBack = () => {
    if (step === 0) router.back();
    else if (step === 3) {
      setSuccessPayload(null);
      setStep(2);
    } else setStep((s) => s - 1);
  };

  const displayEmail = successPayload?.email ?? (isAuthenticated ? user?.email ?? "" : guestEmail);
  const displayName =
    successPayload?.guestName ?? (isAuthenticated ? user?.name ?? user?.email ?? "" : guestFullName);

  const handlePayNow = async () => {
    if (!validateStep2() || !roomId || !room) return;
    if (checkoutDateIssue !== "none") {
      const msg =
        checkoutDateIssue === "past"
          ? t("errors.check_in_past")
          : checkoutDateIssue === "order"
            ? t("errors.check_out_before_check_in")
            : t("errors.invalid_date_format");
      setErrors((prev) => ({ ...prev, payment: msg }));
      runShake();
      return;
    }
    setProcessing(true);
    setErrors((e) => {
      const { payment: _p, ...rest } = e;
      return rest;
    });
    try {
      trackEvent("checkout_submit_attempt", { mode: checkoutMode, authenticated: isAuthenticated });
      const guestData =
        isAuthenticated && checkoutMode === "account"
          ? undefined
          : {
              full_name: guestFullName.trim(),
              email: guestEmail.trim(),
              phone: fullPhone,
              address: guestAddress.trim() || undefined,
              guest_id_number: guestIdPassport.trim(),
              agree_to_terms: termsAgree && paymentTermsAgree,
              newsletter_subscription: newsletterSubscription,
            };
      const { reservation_reference } = await reservationsService.create(
        {
          room: Number(roomId) || room.id,
          check_in: checkIn,
          check_out: checkOut,
          adults,
          children: children || undefined,
          special_requests: specialRequests || undefined,
        },
        guestData
      );
      trackEvent("reservation_created", {
        reservation_reference,
        mode: guestData ? "guest" : "authenticated",
      });
      await AsyncStorage.setItem(
        GUEST_INFO_STORAGE_KEY,
        JSON.stringify({
          fullName: guestFullName,
          email: guestEmail,
          phone: fullPhone,
          address: guestAddress,
          newsletterSubscription,
        })
      );
      const paymentData = {
        amount: total,
        currency: APP_CURRENCY_CODE,
        paymentMethod,
        reservationReference: reservation_reference,
      };
      const result = await processPayment(paymentData);
      if (result.success) {
        setPaymentStatus("success");
        const payRef = result.reference ?? reservation_reference;
        setSuccessPayload({
          reservationRef: reservation_reference,
          paymentRef: payRef,
          roomTitle: getPublicRoomTitle(room),
          email: displayEmail || guestEmail,
          guestName: displayName || guestFullName,
          total,
          isGuest: !!guestData,
        });
        resetPayment();
        setStep(3);
        trackEvent("checkout_completed", { reservation_reference });
      } else {
        trackEvent("checkout_payment_failed", { code: result.errorCode ?? "generic" });
        setPaymentStatus("failed", result.errorCode ?? "generic");
        const msg = result.errorCode ? t(`payment.${result.errorCode}`) : result.message;
        setErrors((e) => ({ ...e, payment: msg ?? t("errors.server_error") }));
      }
    } catch (e: unknown) {
      const raw = resolveErrorMessageForDisplay(e);
      trackEvent("checkout_submit_failed", { message: raw });
      setPaymentStatus("failed");
      const conflict = /409|conflict|unavailable|not available|booked|duplicate|room_not_available/i.test(raw);
      setErrors((prev) => ({
        ...prev,
        payment: conflict ? t("errors.room_not_available") + " " + t("booking.try_other_dates") : raw,
      }));
    } finally {
      setProcessing(false);
    }
  };

  const roomImage = useMemo(() => {
    const raw = room?.images?.[0];
    const u = resolveApiAssetUrl(typeof raw === "string" ? raw : "");
    return (
      u ||
      "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=400"
    );
  }, [room?.images?.[0]]);

  const stepTitles = [
    t("booking.step_guest"),
    t("booking.step_summary"),
    t("booking.step_payment"),
    t("booking.step_confirm"),
  ];

  const showFieldCheck = (field: string, ok: boolean) =>
    touched[field] && ok ? (
      <MaterialCommunityIcons
        name="check-circle"
        size={20}
        color={colors.success}
        importantForAccessibility="no-hide-descendants"
      />
    ) : null;

  const cardWrap = (children: React.ReactNode) => (
    <GuestSurface style={[styles.card, isRTL && styles.cardRTL]} padding={5}>
      {children}
    </GuestSurface>
  );

  const checkoutCrumbs = [
    { label: t("rooms.breadcrumb_home"), href: "/(tabs)" },
    { label: t("rooms.breadcrumb_rooms"), href: "/(tabs)/rooms" },
    ...(roomIdOk ? [{ label: getPublicRoomTitle(room ?? {}), href: `/(rooms)/${roomId}` }] : []),
    { label: t("booking.checkout_title", { defaultValue: "Checkout" }) },
  ];

  const orderSummary =
    room && step > 0 && step < 3 ? (
      <CheckoutOrderSummary
        room={room}
        roomImage={roomImage}
        checkIn={checkIn}
        checkOut={checkOut}
        nights={nights}
        adults={adults}
        children={children}
        roomCharges={roomCharges}
        taxes={taxes}
        serviceFee={serviceFee}
        discountAmount={discountAmount}
        total={total}
        sticky={isDesktop}
      />
    ) : null;

  return (
    <GuestAppShell
      scrollMode="child"
      hideFooter
      showBack
      backHref={roomIdOk ? `/(rooms)/${roomId}` : "/(tabs)/rooms"}
      breadcrumbs={checkoutCrumbs}
      contentStyle={styles.shellContent}
    >
      <View style={styles.screen}>
        <View style={styles.progressWrap}>
          <Text style={[styles.stepCaption, isRTL && styles.textRTL]} accessibilityRole="header">
            {t("common.step", { current: step + 1, total: STEPS })}
          </Text>
          <CheckoutProgress step={step} totalSteps={STEPS} labels={stepTitles} />
        </View>

        <View style={[styles.mainRow, isDesktop && styles.mainRowDesktop, isRTL && styles.mainRowRTL]}>
          <ScrollView
            style={[styles.scroll, isDesktop && styles.scrollMain]}
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingBottom: insets.bottom + (step === 3 ? 32 : step === 2 ? 24 : 16),
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
        {roomId && !roomIdOk ? (
          <View style={[styles.validationBanner, { marginBottom: 16 }]} accessibilityRole="alert">
            <MaterialCommunityIcons name="link-variant-off" size={22} color={colors.error} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={[styles.validationBannerText, { marginBottom: 8 }]}>
                {t("booking.invalid_room_link", {
                  defaultValue:
                    "This checkout link does not contain a valid room ID (for example a mistyped URL or an app route used as a room code).",
                })}
              </Text>
              <Pressable
                onPress={() => router.replace("/(tabs)/rooms")}
                style={styles.outlineBtn}
                accessibilityRole="button"
              >
                <Text style={styles.outlineBtnText}>{t("nav.rooms", { defaultValue: "Browse rooms" })}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {roomIdOk && checkoutDateIssue !== "none" && step < 3 ? (
          <View style={[styles.validationBanner, { marginBottom: 16 }]} accessibilityRole="alert">
            <MaterialCommunityIcons name="calendar-alert" size={22} color={colors.error} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={[styles.validationBannerText, { marginBottom: 8 }]}>
                {checkoutDateIssue === "past"
                  ? t("errors.check_in_past")
                  : checkoutDateIssue === "order"
                    ? t("errors.check_out_before_check_in")
                    : t("errors.invalid_date_format")}
              </Text>
              <Pressable
                onPress={() => router.replace("/(tabs)/rooms")}
                style={styles.outlineBtn}
                accessibilityRole="button"
              >
                <Text style={styles.outlineBtnText}>{t("nav.rooms", { defaultValue: "Browse rooms" })}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {step === 0 && (
          <SlideLeftView key="s0">
            {Object.keys(errors).length > 0 ? (
              <View style={styles.validationBanner} accessibilityRole="alert">
                <MaterialCommunityIcons name="alert-circle-outline" size={20} color={colors.error} />
                <Text style={styles.validationBannerText}>{t("booking.validation_fix_below")}</Text>
              </View>
            ) : null}

            {cardWrap(
              <>
                <Text style={[styles.cardTitle, isRTL && styles.textRTL]}>{t("booking.guest_info")}</Text>
                <View style={[styles.segmented, isRTL && styles.rowReverse]}>
                  <Pressable
                    onPress={() => setCheckoutMode("guest")}
                    style={[styles.segItem, checkoutMode === "guest" && styles.segItemActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: checkoutMode === "guest" }}
                  >
                    <Text style={[styles.segText, checkoutMode === "guest" && styles.segTextActive]}>
                      {t("booking.guest_checkout")}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setCheckoutMode("account");
                      if (!isAuthenticated) {
                        router.push({
                          pathname: "/(auth)/login",
                          params: { returnTo: "/(booking)/checkout" },
                        });
                      }
                    }}
                    style={[styles.segItem, checkoutMode === "account" && styles.segItemActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: checkoutMode === "account" }}
                  >
                    <Text style={[styles.segText, checkoutMode === "account" && styles.segTextActive]}>
                      {t("auth.sign_in")}
                    </Text>
                  </Pressable>
                </View>

                {isAuthenticated && checkoutMode === "account" ? (
                  <View style={styles.signedInCard}>
                    <MaterialCommunityIcons name="account-check" size={28} color={colors.primary} />
                    <Text style={[styles.signedInTitle, isRTL && styles.textRTL]}>
                      {t("booking.signed_in_as")}
                    </Text>
                    <Text style={[styles.signedInEmail, isRTL && styles.textRTL]}>{user?.email}</Text>
                  </View>
                ) : null}

                {!isAuthenticated ? (
                  <View style={styles.loginCard}>
                    <Text style={[styles.loginTitle, isRTL && styles.textRTL]}>
                      {t("booking.sign_in_faster_title")}
                    </Text>
                    <Text style={[styles.loginSub, isRTL && styles.textRTL]}>
                      {t("booking.sign_in_faster_subtitle")}
                    </Text>
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: "/(auth)/login",
                          params: { returnTo: "/(booking)/checkout" },
                        })
                      }
                      style={styles.loginCta}
                      accessibilityRole="button"
                      accessibilityLabel={t("auth.sign_in")}
                    >
                      <Text style={styles.loginCtaText}>{t("auth.sign_in")}</Text>
                    </Pressable>
                    <Pressable onPress={() => setCheckoutMode("guest")} accessibilityRole="link">
                      <Text style={styles.linkText}>{t("booking.continue_as_guest")}</Text>
                    </Pressable>
                  </View>
                ) : null}

                {(!isAuthenticated || checkoutMode === "guest") && (
                  <>
                    <Input
                      label={t("auth.full_name")}
                      value={guestFullName}
                      onChangeText={(v) => {
                        setGuestFullName(v);
                        if (v.trim().length >= 2) patchError("fullName");
                      }}
                      onBlur={() => onBlurField("fullName")}
                      error={errors.fullName}
                      placeholder={t("auth.full_name_placeholder")}
                      accessibilityLabel={t("auth.full_name")}
                      leftIcon={<MaterialCommunityIcons name="account-outline" size={22} color={colors.gray500} />}
                      rightIcon={showFieldCheck("fullName", guestFullName.trim().length >= 2)}
                    />
                    <Input
                      label={t("auth.email")}
                      value={guestEmail}
                      onChangeText={(v) => {
                        setGuestEmail(v);
                        if (z.string().email().safeParse(v.trim()).success) patchError("email");
                      }}
                      onBlur={() => onBlurField("email")}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      error={errors.email}
                      placeholder={t("auth.email_placeholder")}
                      accessibilityLabel={t("auth.email")}
                      leftIcon={<MaterialCommunityIcons name="email-outline" size={22} color={colors.gray500} />}
                      rightIcon={showFieldCheck("email", z.string().email().safeParse(guestEmail.trim()).success)}
                    />
                    <PhoneInput
                      label={t("auth.phone")}
                      value={phoneNational}
                      dialCode={phoneDial}
                      onDialCodeChange={setPhoneDial}
                      onChangeText={(v) => {
                        setPhoneNational(v);
                        if (guestInfoSchema.shape.phone.safeParse(fullPhone).success) patchError("phone");
                      }}
                      error={errors.phone}
                      placeholder={t("auth.phone_placeholder")}
                      accessibilityLabel={t("auth.phone")}
                    />
                    <Text
                      style={[styles.textAreaLabel, isRTL && styles.textRTL]}
                      accessibilityRole="text"
                    >
                      {t("payment.street_address")}
                    </Text>
                    <View style={[styles.textAreaRow, !!errors.address && styles.textAreaRowError]}>
                      <MaterialCommunityIcons name="map-marker-outline" size={22} color={colors.gray500} />
                      <TextInput
                        value={guestAddress}
                        onChangeText={setGuestAddress}
                        placeholder={t("payment.street_address")}
                        placeholderTextColor={colors.gray500}
                        style={[styles.textArea, isRTL && styles.textRTL]}
                        multiline
                        accessibilityLabel={t("payment.street_address")}
                      />
                    </View>
                    <Input
                      label={t("booking.id_passport")}
                      value={guestIdPassport}
                      onChangeText={(v) => {
                        setGuestIdPassport(v);
                        if (guestInfoSchema.shape.idPassport.safeParse(v.trim()).success) patchError("idPassport");
                      }}
                      placeholder={t("booking.id_passport")}
                      accessibilityLabel={t("booking.id_passport")}
                      error={errors.idPassport}
                      leftIcon={<MaterialCommunityIcons name="card-account-details-outline" size={22} color={colors.gray500} />}
                    />
                    <Text style={[styles.textAreaLabel, isRTL && styles.textRTL]}>{t("booking.special_requests")}</Text>
                    <TextInput
                      value={specialRequests}
                      onChangeText={setSpecialRequests}
                      placeholder={t("booking.special_requests")}
                      placeholderTextColor={colors.gray500}
                      style={[styles.textArea, styles.textAreaBorder, isRTL && styles.textRTL]}
                      multiline
                      accessibilityLabel={t("booking.special_requests")}
                    />
                    <Pressable
                      style={[styles.checkboxRow, isRTL && styles.rowReverse]}
                      onPress={() => setTermsAgree(!termsAgree)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: termsAgree }}
                    >
                      <MaterialCommunityIcons
                        name={termsAgree ? "checkbox-marked" : "checkbox-blank-outline"}
                        size={26}
                        color={termsAgree ? colors.primary : colors.gray500}
                      />
                      <Text style={[styles.checkboxLabel, isRTL && styles.textRTL]}>{t("booking.terms_agree")}</Text>
                    </Pressable>
                    <View style={[styles.legalLinksRow, isRTL && styles.rowReverse]}>
                      <Text style={styles.legalLinksNote}>{t("policies.cta.checkout_note")}</Text>
                      <Pressable onPress={() => router.push("/(tabs)/policies/terms")} hitSlop={6}>
                        <Text style={styles.legalLinksLink}>{t("policies.cta.view_terms")}</Text>
                      </Pressable>
                      <Text style={styles.legalLinksNote}> · </Text>
                      <Pressable onPress={() => router.push("/(tabs)/policies/privacy")} hitSlop={6}>
                        <Text style={styles.legalLinksLink}>{t("policies.cta.view_privacy")}</Text>
                      </Pressable>
                    </View>
                    <Pressable
                      style={[styles.checkboxRow, isRTL && styles.rowReverse]}
                      onPress={() => setNewsletterSubscription(!newsletterSubscription)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: newsletterSubscription }}
                    >
                      <MaterialCommunityIcons
                        name={newsletterSubscription ? "checkbox-marked" : "checkbox-blank-outline"}
                        size={26}
                        color={newsletterSubscription ? colors.primary : colors.gray500}
                      />
                      <Text style={[styles.checkboxLabel, isRTL && styles.textRTL]}>{t("booking.newsletter_subscribe")}</Text>
                    </Pressable>
                  </>
                )}
              </>
            )}
          </SlideLeftView>
        )}

        {step === 1 && (
          <SlideLeftView key="s1">
            {roomLoading ? (
              <View style={styles.skeletonCard}>
                <View style={styles.skeletonImg} />
                <View style={styles.skeletonLine} />
                <View style={[styles.skeletonLine, { width: "60%" }]} />
              </View>
            ) : null}
            {cardWrap(
              <>
                <View style={[styles.summaryHeaderRow, isRTL && styles.rowReverse]}>
                  <Text style={[styles.cardTitle, isRTL && styles.textRTL]}>{t("booking.summary")}</Text>
                  <Pressable
                    onPress={() => setStep(0)}
                    style={styles.iconBtn}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={t("booking.edit_summary")}
                  >
                    <MaterialCommunityIcons name="pencil-outline" size={22} color={colors.primary} />
                  </Pressable>
                </View>
                {room ? (
                  <View style={[styles.roomHero, isRTL && styles.rowReverse]}>
                    <Image
                      source={{ uri: roomImage }}
                      style={styles.roomHeroImg}
                      resizeMode="cover"
                      accessibilityIgnoresInvertColors
                    />
                    <View style={styles.roomHeroText}>
                      <Text style={styles.roomHeroTitle}>{getPublicRoomTitle(room)}</Text>
                      <Text style={styles.roomHeroMeta}>{roomTypeLabel(room)}</Text>
                      <Text style={styles.roomHeroMeta}>
                        {checkIn} → {checkOut}
                      </Text>
                      <Text style={styles.roomHeroPrice}>
                        {formatCurrency(pricePerNight)} / {t("rooms.per_night")}
                      </Text>
                    </View>
                  </View>
                ) : null}
                <View style={styles.table}>
                  <Row label={t("booking.nights")} value={String(nights)} isRTL={isRTL} />
                  <Row label={t("booking.guests")} value={`${adults} · ${children}`} isRTL={isRTL} />
                  <Row label={t("booking.subtotal")} value={formatCurrency(roomCharges)} isRTL={isRTL} bold />
                  <Row label={t("booking.taxes")} value={formatCurrency(taxes)} isRTL={isRTL} />
                  <Row label={t("booking.service_fee")} value={formatCurrency(serviceFee)} isRTL={isRTL} />
                  {discountAmount > 0 ? (
                    <Row label={t("booking.discount")} value={`− ${formatCurrency(discountAmount)}`} isRTL={isRTL} accent />
                  ) : null}
                  <View style={styles.divider} />
                  <Row label={t("booking.total")} value={formatCurrency(total)} isRTL={isRTL} total />
                </View>
                <Text style={[styles.textAreaLabel, isRTL && styles.textRTL]}>{t("booking.promo_code")}</Text>
                <View style={[styles.promoRow, isRTL && styles.rowReverse]}>
                  <TextInput
                    value={promoCode}
                    onChangeText={(v) => {
                      setPromoCode(v);
                      setPromoMessage(null);
                    }}
                    placeholder={t("booking.promo_code")}
                    placeholderTextColor={colors.gray500}
                    style={[styles.promoInput, isRTL && styles.textRTL]}
                    accessibilityLabel={t("booking.promo_code")}
                  />
                  <Pressable onPress={applyPromo} style={styles.promoApply} accessibilityRole="button">
                    <Text style={styles.promoApplyText}>{t("booking.apply_promo")}</Text>
                  </Pressable>
                </View>
                {promoMessage === "ok" ? (
                  <Text style={styles.promoOk}>{t("booking.promo_applied")}</Text>
                ) : null}
                {promoMessage === "bad" ? (
                  <Text style={styles.promoBad}>{t("booking.promo_invalid")}</Text>
                ) : null}
                <Pressable
                  onPress={() => setPolicyExpanded(!policyExpanded)}
                  style={[styles.policyHeader, isRTL && styles.rowReverse]}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: policyExpanded }}
                >
                  <MaterialCommunityIcons name={policyExpanded ? "chevron-up" : "chevron-down"} size={22} color={colors.gray700} />
                  <Text style={styles.policyHeaderText}>
                    {policyExpanded ? t("booking.policy_collapse") : t("booking.policy_expand")}
                  </Text>
                </Pressable>
                {policyExpanded ? (
                  <Text style={[styles.policyBody, isRTL && styles.textRTL]}>{t("booking.cancellation_policy")}</Text>
                ) : null}
              </>
            )}
          </SlideLeftView>
        )}

        {step === 2 && (
          <SlideLeftView key="s2">
            <RNAnimated.View style={{ transform: [{ translateX: shakeX }] }}>
              {cardWrap(
                <>
                  <Text style={[styles.cardTitle, isRTL && styles.textRTL]}>{t("payment.title")}</Text>
                  <Text style={[styles.textAreaLabel, isRTL && styles.textRTL]}>{t("payment.method")}</Text>
                  <View style={styles.methodGrid}>
                    {PAYMENT_METHODS_UI.map((method) => (
                      <Pressable
                        key={method}
                        onPress={() => setPaymentMethod(method)}
                        style={[styles.methodCard, paymentMethod === method && styles.methodCardActive]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: paymentMethod === method }}
                        accessibilityLabel={t(`payment.${method === "card" ? "card" : method === "paypal" ? "paypal" : "cash"}`)}
                      >
                        <MaterialCommunityIcons
                          name={
                            method === "card"
                              ? "credit-card-outline"
                              : method === "paypal"
                                ? "credit-card"
                                : "cash-multiple"
                          }
                          size={26}
                          color={paymentMethod === method ? colors.white : colors.gray700}
                        />
                        <Text
                          style={[styles.methodCardText, paymentMethod === method && styles.methodCardTextActive]}
                          numberOfLines={2}
                        >
                          {t(`payment.${method === "card" ? "card" : method === "paypal" ? "paypal" : "cash"}`)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  {paymentMethod === "card" ? (
                    <>
                      <Input
                        label={t("payment.card_number")}
                        value={cardDetails.number.replace(/(\d{4})/g, "$1 ").trim()}
                        onChangeText={(v) =>
                          setCardDetails({ number: v.replace(/\D/g, "").slice(0, 19) })
                        }
                        error={errors.number}
                        keyboardType="numeric"
                        placeholder="1234 5678 9012 3456"
                        accessibilityLabel={t("payment.card_number")}
                        leftIcon={<MaterialCommunityIcons name="credit-card-outline" size={22} color={colors.gray500} />}
                        rightIcon={
                          <MaterialCommunityIcons
                            name={cardBrandIcon(getCardType(cardDetails.number))}
                            size={20}
                            color={colors.gray500}
                          />
                        }
                      />
                      <View style={[styles.row2, isRTL && styles.rowReverse]}>
                        <Input
                          label={t("payment.expiry")}
                          value={cardDetails.expiry}
                          onChangeText={(v) => setCardDetails({ expiry: v })}
                          error={errors.expiry}
                          placeholder="MM/YY"
                          containerClassName="flex-1"
                          accessibilityLabel={t("payment.expiry")}
                        />
                        <Input
                          label={t("payment.cvv")}
                          value={cardDetails.cvv}
                          onChangeText={(v) => setCardDetails({ cvv: v.replace(/\D/g, "").slice(0, 4) })}
                          error={errors.cvv}
                          keyboardType="numeric"
                          secureTextEntry
                          containerClassName="flex-1"
                          accessibilityLabel={t("payment.cvv")}
                        />
                      </View>
                      <Input
                        label={t("payment.cardholder_name")}
                        value={cardDetails.name}
                        onChangeText={(v) => setCardDetails({ name: v })}
                        error={errors.name}
                        accessibilityLabel={t("payment.cardholder_name")}
                      />
                      <Pressable
                        style={[styles.checkboxRow, isRTL && styles.rowReverse]}
                        onPress={() => setCardDetails({ saveCard: !cardDetails.saveCard })}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: cardDetails.saveCard }}
                      >
                        <MaterialCommunityIcons
                          name={cardDetails.saveCard ? "checkbox-marked" : "checkbox-blank-outline"}
                          size={26}
                          color={cardDetails.saveCard ? colors.primary : colors.gray500}
                        />
                        <Text style={[styles.checkboxLabel, isRTL && styles.textRTL]}>{t("payment.save_card")}</Text>
                      </Pressable>
                      <Text style={[styles.billingTitle, isRTL && styles.textRTL]}>{t("payment.street_address")}</Text>
                      <Input
                        value={billingAddress.street}
                        onChangeText={(v) => setBillingAddress({ street: v })}
                        error={errors.street}
                        accessibilityLabel={t("payment.street_address")}
                      />
                      <View style={[styles.row2, isRTL && styles.rowReverse]}>
                        <Input
                          label={t("payment.city")}
                          value={billingAddress.city}
                          onChangeText={(v) => setBillingAddress({ city: v })}
                          error={errors.city}
                          containerClassName="flex-1"
                          accessibilityLabel={t("payment.city")}
                        />
                        <Input
                          label={t("payment.postal_code")}
                          value={billingAddress.postalCode}
                          onChangeText={(v) => setBillingAddress({ postalCode: v })}
                          error={errors.postalCode}
                          containerClassName="flex-1"
                          accessibilityLabel={t("payment.postal_code")}
                        />
                      </View>
                      <Input
                        label={t("payment.country")}
                        value={billingAddress.country}
                        onChangeText={(v) => setBillingAddress({ country: v })}
                        error={errors.country}
                        accessibilityLabel={t("payment.country")}
                      />
                    </>
                  ) : null}

                  <View style={[styles.secureRow, isRTL && styles.rowReverse]}>
                    <MaterialCommunityIcons name="lock-check-outline" size={20} color={colors.primary} />
                    <Text style={[styles.secureText, isRTL && styles.textRTL]}>
                      {t("payment.secure_payment")} · {t("payment.pci_compliance")}
                    </Text>
                  </View>
                  <Pressable
                    style={[styles.checkboxRow, isRTL && styles.rowReverse]}
                    onPress={() => setPaymentTermsAgree(!paymentTermsAgree)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: paymentTermsAgree }}
                  >
                    <MaterialCommunityIcons
                      name={paymentTermsAgree ? "checkbox-marked" : "checkbox-blank-outline"}
                      size={26}
                      color={paymentTermsAgree ? colors.primary : colors.gray500}
                    />
                    <Text style={[styles.checkboxLabel, isRTL && styles.textRTL]}>{t("payment.terms_agree")}</Text>
                  </Pressable>
                  {errors.terms ? <Text style={styles.errorText}>{errors.terms}</Text> : null}
                  {errors.payment ? (
                    <View style={styles.paymentErrBox}>
                      <Text style={styles.errorText}>{errors.payment}</Text>
                      <Text style={styles.errorHint}>
                        {paymentMethod === "card"
                          ? t("booking.payment_retry_hint", {
                              defaultValue: "Check your card details or try another payment method.",
                            })
                          : t("booking.payment_retry_hint_no_card", {
                              defaultValue: "Please try again or contact support if the problem continues.",
                            })}
                      </Text>
                      <Pressable onPress={handlePayNow} style={styles.retryBtn} accessibilityRole="button">
                        <Text style={styles.retryBtnText}>{t("common.retry")}</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </>
              )}
            </RNAnimated.View>
          </SlideLeftView>
        )}

        {step === 3 && successPayload ? (
          <SlideLeftView key="s3">
            <View style={styles.confettiLayer} pointerEvents="none">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <FadeInViewDelayed key={i} delayMs={i * 55} style={[styles.confettiPiece, { left: `${(i * 11) % 92}%` }]}>
                  <View
                    style={[
                      styles.confettiDot,
                      { backgroundColor: [colors.primary, colors.secondary, colors.accent][i % 3] },
                    ]}
                  />
                </FadeInViewDelayed>
              ))}
            </View>
            <ScaleInView>
              <View style={styles.successIconWrap}>
                <MaterialCommunityIcons name="check-decagram" size={64} color={colors.success} />
              </View>
            </ScaleInView>
            <Text style={[styles.thankYou, isRTL && styles.textRTL]}>{t("booking.thank_you_book")}</Text>
            <Text style={[styles.emailSent, isRTL && styles.textRTL]}>{t("booking.email_confirmation_sent")}</Text>
            {cardWrap(
              <>
                <Text style={[styles.refLabel, isRTL && styles.textRTL]}>{t("booking.reference")}</Text>
                <Text style={styles.refValue} selectable accessibilityLabel={successPayload.reservationRef}>
                  {successPayload.reservationRef}
                </Text>
                <Pressable
                  onPress={() =>
                    Share.share({
                      message: `${t("booking.reference")}: ${successPayload.reservationRef}`,
                    })
                  }
                  style={styles.outlineBtn}
                  accessibilityRole="button"
                  accessibilityLabel={t("booking.copy_reference")}
                >
                  <Text style={styles.outlineBtnText}>{t("booking.copy_reference")}</Text>
                </Pressable>
                <View style={styles.divider} />
                <Text style={[styles.summaryLine, isRTL && styles.textRTL]}>
                  {successPayload.roomTitle}
                </Text>
                <Text style={[styles.summaryLine, isRTL && styles.textRTL]}>
                  {displayName} · {displayEmail}
                </Text>
                <Text style={[styles.summaryTotal, isRTL && styles.textRTL]}>
                  {t("booking.total")}: {formatCurrency(successPayload.total)}
                </Text>
              </>
            )}
            {successPayload.isGuest ? (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/(auth)/register",
                    params: { email: successPayload.email },
                  })
                }
                style={styles.createAccountBanner}
                accessibilityRole="button"
              >
                <Text style={styles.createAccountText}>{t("booking.create_account_manage")}</Text>
              </Pressable>
            ) : null}
          </SlideLeftView>
        ) : null}
          </ScrollView>
          {isDesktop && orderSummary ? <View style={styles.summaryAside}>{orderSummary}</View> : null}
        </View>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {step < 3 ? (
          <View style={[styles.bottomInner, isRTL && styles.rowReverse]}>
            <Pressable
              onPress={goBack}
              style={styles.backBottom}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t("common.back")}
            >
              <Text style={styles.backBottomText}>{t("common.back")}</Text>
            </Pressable>
            {step < 2 ? (
              <AnimatedButton
                onPress={() => {
                  const blocked =
                    (!canProceedStep0 && step === 0) ||
                    (checkoutDateIssue !== "none" && (step === 0 || step === 1)) ||
                    (step === 1 && ((!room && !roomLoading) || !roomIdOk));
                  if (!blocked) goNext();
                }}
                style={[
                  styles.bottomPrimaryWrap,
                  ((step === 0 || step === 1) && checkoutDateIssue !== "none") ||
                    (step === 1 && ((!room && !roomLoading) || !roomIdOk))
                    ? styles.bottomPrimaryDisabled
                    : null,
                ]}
                accessibilityRole="button"
                accessibilityState={{
                  disabled:
                    (!canProceedStep0 && step === 0) ||
                    (checkoutDateIssue !== "none" && (step === 0 || step === 1)) ||
                    (step === 1 && ((!room && !roomLoading) || !roomIdOk)),
                }}
              >
                <View
                  style={[
                    styles.primaryBtn,
                    ((!canProceedStep0 && step === 0) ||
                      (checkoutDateIssue !== "none" && (step === 0 || step === 1)) ||
                      (step === 1 && ((!room && !roomLoading) || !roomIdOk))) &&
                      styles.primaryBtnDisabled,
                  ]}
                >
                  {roomLoading && step === 1 && roomIdOk ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.primaryBtnText}>{t("common.next")}</Text>
                  )}
                </View>
              </AnimatedButton>
            ) : (
              <AnimatedButton
                onPress={() => {
                  if (!isProcessing && checkoutDateIssue === "none") void handlePayNow();
                }}
                style={[
                  styles.bottomPrimaryWrap,
                  (isProcessing || checkoutDateIssue !== "none") && styles.bottomPrimaryDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel={t("payment.pay_now")}
                accessibilityState={{
                  disabled: isProcessing || checkoutDateIssue !== "none",
                }}
              >
                <View
                  style={[
                    styles.primaryBtn,
                    (isProcessing || checkoutDateIssue !== "none") && styles.primaryBtnDisabled,
                  ]}
                >
                  {isProcessing ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.primaryBtnText}>{t("payment.pay_now")}</Text>
                  )}
                </View>
              </AnimatedButton>
            )}
          </View>
        ) : (
          <View style={styles.bottomStack}>
            <AnimatedButton
              onPress={() => router.replace("/(tabs)/bookings")}
              style={styles.bottomFullWrap}
              accessibilityRole="button"
              accessibilityLabel={t("booking.view_booking")}
            >
              <View style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>{t("booking.view_booking")}</Text>
              </View>
            </AnimatedButton>
            <Pressable
              onPress={() =>
                successPayload &&
                Share.share({
                  message: `Stayline ${t("booking.reference")}: ${successPayload.reservationRef}\n${t("booking.total")}: ${formatCurrency(successPayload.total)}`,
                })
              }
              style={styles.outlineBtnFull}
              accessibilityRole="button"
            >
              <Text style={styles.outlineBtnText}>{t("booking.download_receipt")}</Text>
            </Pressable>
            <Pressable onPress={() => router.replace("/(tabs)")} accessibilityRole="link">
              <Text style={styles.linkCenter}>{t("booking.back_home")}</Text>
            </Pressable>
          </View>
        )}
      </View>
      </View>
    </GuestAppShell>
  );
}

function Row({
  label,
  value,
  isRTL,
  bold,
  total,
  accent,
}: {
  label: string;
  value: string;
  isRTL: boolean;
  bold?: boolean;
  total?: boolean;
  accent?: boolean;
}) {
  return (
    <View style={[styles.tableRow, isRTL && styles.rowReverse]}>
      <Text style={[styles.tableLabel, bold && styles.tableLabelBold, isRTL && styles.textRTL]}>{label}</Text>
      <Text
        style={[
          styles.tableValue,
          bold && styles.tableValueBold,
          total && styles.tableTotal,
          accent && { color: colors.success },
          isRTL && styles.textRTL,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  shellContent: { flex: 1, minHeight: 0 },
  screen: {
    flex: 1,
    backgroundColor: surfaces.page,
    ...(Platform.OS === "web" ? { minHeight: 0 } : null),
  },
  progressWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: surfaces.card,
  },
  mainRow: { flex: 1 },
  mainRowDesktop: { flexDirection: "row", gap: 20, paddingHorizontal: 8 },
  mainRowRTL: { flexDirection: "row-reverse" },
  scrollMain: { flex: 1, minWidth: 0 },
  summaryAside: { width: 360, paddingTop: 16, paddingRight: 16 },
  scroll: { flex: 1 },
  stickyHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  stepCaption: { fontSize: 13, color: colors.gray600, fontWeight: "600", marginBottom: 8 },
  segmentedProgress: { flexDirection: "row", justifyContent: "space-between", gap: 4 },
  progressSegWrap: { flex: 1, alignItems: "center" },
  progressSeg: {
    height: 4,
    width: "100%",
    borderRadius: 2,
    backgroundColor: colors.gray200,
    marginBottom: 4,
  },
  progressSegActive: { backgroundColor: colors.primary },
  progressLabel: { fontSize: 10, color: colors.gray500, textAlign: "center" },
  progressLabelActive: { color: colors.primary, fontWeight: "700" },
  validationBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.errorLight + "22",
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 12,
  },
  validationBannerText: { flex: 1, color: colors.error, fontSize: 13, fontWeight: "600" },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    ...shadows.md,
  },
  cardRTL: {},
  cardTitle: { fontSize: 18, fontWeight: "700", color: colors.gray900, marginBottom: 14 },
  segmented: {
    flexDirection: "row",
    backgroundColor: colors.gray100,
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  segItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
    minHeight: 44,
    justifyContent: "center",
  },
  segItemActive: { backgroundColor: colors.white, ...shadows.sm },
  segText: { fontSize: 13, fontWeight: "600", color: colors.gray600 },
  segTextActive: { color: colors.primary },
  signedInCard: {
    alignItems: "center",
    padding: 16,
    backgroundColor: colors.primaryLight + "18",
    borderRadius: 12,
    marginBottom: 16,
  },
  signedInTitle: { fontSize: 13, color: colors.primaryDark, fontWeight: "600" },
  signedInEmail: { fontSize: 15, fontWeight: "700", color: colors.gray900, marginTop: 4 },
  loginCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    backgroundColor: colors.gray50,
  },
  loginTitle: { fontSize: 15, fontWeight: "700", color: colors.gray900 },
  loginSub: { fontSize: 13, color: colors.gray600, marginTop: 4, marginBottom: 12 },
  loginCta: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    minHeight: 44,
    justifyContent: "center",
  },
  loginCtaText: { color: colors.white, fontWeight: "700" },
  linkText: { color: colors.primary, fontWeight: "600", marginTop: 12, fontSize: 14 },
  textAreaLabel: { fontSize: 14, fontWeight: "500", color: colors.gray700, marginBottom: 6 },
  textAreaRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingTop: 10,
    marginBottom: 16,
    minHeight: 88,
    backgroundColor: colors.white,
  },
  textAreaRowError: { borderColor: colors.error },
  textArea: { flex: 1, fontSize: 16, color: colors.gray900, minHeight: 72, textAlignVertical: "top" },
  textAreaBorder: {
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 16,
    minHeight: 88,
    backgroundColor: colors.white,
  },
  checkboxRow: { flexDirection: "row", alignItems: "center", marginTop: 12, gap: 10 },
  legalLinksRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
    marginBottom: 4,
  },
  legalLinksNote: { fontSize: 13, color: colors.gray600 },
  legalLinksLink: { fontSize: 13, fontWeight: "600", color: colors.primary, textDecorationLine: "underline" },
  checkboxLabel: { flex: 1, fontSize: 14, color: colors.gray800 },
  summaryHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  iconBtn: { padding: 8, minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  roomHero: { flexDirection: "row", gap: 12, marginBottom: 16 },
  roomHeroImg: { width: 112, height: 88, borderRadius: 12 },
  roomHeroText: { flex: 1, justifyContent: "center" },
  roomHeroTitle: { fontSize: 17, fontWeight: "700", color: colors.gray900 },
  roomHeroMeta: { fontSize: 13, color: colors.gray600, marginTop: 2 },
  roomHeroPrice: { fontSize: 15, fontWeight: "600", color: colors.primary, marginTop: 6 },
  table: { marginTop: 4 },
  tableRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 },
  tableLabel: { fontSize: 14, color: colors.gray600 },
  tableLabelBold: { fontWeight: "600", color: colors.gray800 },
  tableValue: { fontSize: 14, color: colors.gray800 },
  tableValueBold: { fontWeight: "600" },
  tableTotal: { fontSize: 18, fontWeight: "800", color: colors.primary },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 10 },
  promoRow: { flexDirection: "row", gap: 8, alignItems: "center", marginBottom: 8 },
  promoInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    minHeight: 48,
    fontSize: 16,
    color: colors.gray900,
  },
  promoApply: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    minHeight: 48,
    justifyContent: "center",
    borderRadius: radius.md,
  },
  promoApplyText: { color: colors.white, fontWeight: "700" },
  promoOk: { color: colors.success, fontSize: 13, marginBottom: 8 },
  promoBad: { color: colors.error, fontSize: 13, marginBottom: 8 },
  policyHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, minHeight: 44 },
  policyHeaderText: { fontSize: 14, fontWeight: "600", color: colors.primary },
  policyBody: { fontSize: 13, color: colors.gray600, marginTop: 4, lineHeight: 20 },
  methodGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 8 },
  methodCard: {
    width: Platform.OS === "web" ? "30%" : "31%",
    minWidth: 100,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 6,
    minHeight: 88,
    justifyContent: "center",
  },
  methodCardActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  methodCardText: { fontSize: 11, fontWeight: "600", color: colors.gray700, textAlign: "center" },
  methodCardTextActive: { color: colors.white },
  row2: { flexDirection: "row", gap: 12 },
  secureRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
  secureText: { flex: 1, fontSize: 12, color: colors.primary, fontWeight: "500" },
  paymentErrBox: { marginTop: 12, padding: 12, borderRadius: 10, backgroundColor: colors.errorLight + "18" },
  errorText: { color: colors.error, fontSize: 14, fontWeight: "600" },
  errorHint: { fontSize: 12, color: colors.gray600, marginTop: 6 },
  retryBtn: { marginTop: 10, alignSelf: "flex-start", paddingVertical: 8, paddingHorizontal: 14 },
  retryBtnText: { color: colors.primary, fontWeight: "700" },
  skeletonCard: { backgroundColor: colors.white, borderRadius: 16, padding: 16, marginBottom: 12, ...shadows.sm },
  skeletonImg: { height: 100, backgroundColor: colors.gray200, borderRadius: 12, marginBottom: 12 },
  skeletonLine: { height: 14, backgroundColor: colors.gray200, borderRadius: 4, marginBottom: 8, width: "90%" },
  confettiLayer: { height: 48, marginBottom: 8, position: "relative" },
  confettiPiece: { position: "absolute", top: 4 },
  confettiDot: { width: 8, height: 8, borderRadius: 4 },
  successIconWrap: { alignItems: "center", marginBottom: 8 },
  thankYou: { fontSize: 22, fontWeight: "800", color: colors.gray900, textAlign: "center", marginBottom: 6 },
  emailSent: { fontSize: 14, color: colors.gray600, textAlign: "center", marginBottom: 12 },
  refLabel: { fontSize: 13, color: colors.gray600, marginBottom: 4 },
  refValue: { fontSize: 22, fontWeight: "800", color: colors.primary, letterSpacing: 0.5 },
  outlineBtn: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    minHeight: 44,
    justifyContent: "center",
  },
  outlineBtnText: { color: colors.primary, fontWeight: "700" },
  outlineBtnFull: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    minHeight: 48,
  },
  summaryLine: { fontSize: 14, color: colors.gray700, marginBottom: 4 },
  summaryTotal: { fontSize: 18, fontWeight: "800", color: colors.primary, marginTop: 8 },
  createAccountBanner: {
    marginTop: 12,
    padding: 14,
    backgroundColor: colors.primaryLight + "22",
    borderRadius: 12,
    alignItems: "center",
  },
  createAccountText: { color: colors.primaryDark, fontWeight: "700", fontSize: 14 },
  bottomBar: {
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    flexShrink: 0,
    ...shadows.md,
    ...(Platform.OS === "web"
      ? { position: "sticky" as const, bottom: 0, zIndex: 30 }
      : {}),
  },
  bottomInner: { flexDirection: "row", alignItems: "center", gap: 12 },
  backBottom: { paddingVertical: 12, paddingHorizontal: 8, minHeight: 44, justifyContent: "center" },
  backBottomText: { fontSize: 16, fontWeight: "600", color: colors.gray700 },
  bottomPrimaryWrap: { flex: 1 },
  bottomPrimaryDisabled: { opacity: 0.5 },
  bottomFullWrap: { width: "100%" },
  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    ...shadows.sm,
  },
  primaryBtnDisabled: { opacity: 0.55 },
  primaryBtnText: { color: colors.white, fontSize: 16, fontWeight: "800" },
  bottomStack: { gap: 10 },
  linkCenter: { textAlign: "center", color: colors.primary, fontWeight: "600", paddingVertical: 8, fontSize: 15 },
  rowReverse: { flexDirection: "row-reverse" },
  textRTL: { writingDirection: "rtl" },
  billingTitle: { fontSize: 14, fontWeight: "600", color: colors.gray800, marginBottom: 8, marginTop: 8 },
});
