/**
 * Staff “New reservation” modal — guest snapshot, stay, room picker (nested modal on web), payment.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  Modal,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  I18nManager,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Button, Input, PhoneInput, DatePicker } from "@/components/ui";
import { colors, radius, spacing, typography, shadows } from "@/components/ui/theme";
import { DEFAULT_COUNTRY } from "@/data/countries";
import {
  createAdminReservation,
  getAdminRooms,
  getBookingPlatforms,
  type AdminReservation,
  type AdminReservationCreateBody,
} from "@/services/admin.service";
import { getErrorMessage } from "@/utils/errorHandler";

const PAYMENT_OPTIONS = [
  { value: "Cash", labelKey: "reservations.new_payment_cash", label: "Cash" },
  { value: "Card", labelKey: "reservations.new_payment_card", label: "Card" },
  { value: "Bank transfer", labelKey: "reservations.new_payment_bank", label: "Bank transfer" },
  { value: "Other", labelKey: "reservations.new_payment_other", label: "Other" },
] as const;

const IS_WEB = Platform.OS === "web";

/** Align with backend `BOOKING_TAX_RATE` default (0.10) for estimates only. */
const DEFAULT_BOOKING_TAX_RATE = 0.1;

type RoomRow = {
  id?: number;
  room_number?: string;
  room_name?: string;
  websites_price_per_night?: string | number;
  price_per_night?: string | number;
};

function normalizeDecimalInput(s: string) {
  return s.trim().replace(/,/g, ".").replace(/[^\d.]/g, "");
}

function FieldHint({
  labelFor,
  hintKey,
  defaultHint,
}: {
  labelFor: (key: string, def: string) => string;
  hintKey: string;
  defaultHint: string;
}) {
  return (
    <Pressable
      onPress={() => Alert.alert(labelFor("common.help", "Help"), labelFor(hintKey, defaultHint))}
      accessibilityRole="button"
      accessibilityLabel={labelFor("common.more_info", "More info")}
      hitSlop={10}
    >
      <MaterialCommunityIcons name="help-circle-outline" size={20} color={colors.primaryLight} />
    </Pressable>
  );
}

function formatMoney(n: number | null | undefined, empty = "—") {
  if (n == null || Number.isNaN(n)) return empty;
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function HintLabelRow({
  rowDir,
  labelText,
  labelFor,
  hintKey,
  defaultHint,
}: {
  rowDir: "row" | "row-reverse";
  labelText: string;
  labelFor: (key: string, def: string) => string;
  hintKey: string;
  defaultHint: string;
}) {
  return (
    <View style={[styles.hintLabelRow, { flexDirection: rowDir }]}>
      <Text style={styles.inputLabel}>{labelText}</Text>
      <FieldHint labelFor={labelFor} hintKey={hintKey} defaultHint={defaultHint} />
    </View>
  );
}

export interface NewReservationModalProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (r: AdminReservation) => void;
  labelFor: (key: string, def: string) => string;
}

export function NewReservationModal({ visible, onClose, onCreated, labelFor }: NewReservationModalProps) {
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [passport, setPassport] = useState("");
  const [phoneDial, setPhoneDial] = useState(DEFAULT_COUNTRY.dialCode);
  const [phoneNational, setPhoneNational] = useState("");
  const [roomSearch, setRoomSearch] = useState("");
  const [roomId, setRoomId] = useState<number | null>(null);
  const [roomLabel, setRoomLabel] = useState("");
  const [roomPickerOpen, setRoomPickerOpen] = useState(false);
  /** Filters chip list only; selection is shown in `platformLabel` / source display row. */
  const [sourceFilter, setSourceFilter] = useState("");
  const [platformId, setPlatformId] = useState<number | null>(null);
  const [platformLabel, setPlatformLabel] = useState("");
  const [checkIn, setCheckIn] = useState<Date | null>(() => new Date());
  const [checkOut, setCheckOut] = useState<Date | null>(() => addDays(new Date(), 1));
  const [arrivalTime, setArrivalTime] = useState("");
  const [guestCount, setGuestCount] = useState("1");
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_OPTIONS[0].value);
  const [totalPayment, setTotalPayment] = useState("");
  const [paidNow, setPaidNow] = useState("");
  const [markFullyPaid, setMarkFullyPaid] = useState(false);
  const [notes, setNotes] = useState("");
  const [timeModalOpen, setTimeModalOpen] = useState(false);
  const [timeH, setTimeH] = useState(14);
  const [timeM, setTimeM] = useState(0);

  const { data: platformsRaw = [], isLoading: platformsLoading } = useQuery({
    queryKey: ["booking-platforms"],
    queryFn: getBookingPlatforms,
    enabled: visible,
  });

  const platforms = useMemo(() => {
    const q = sourceFilter.trim().toLowerCase();
    if (!q) return platformsRaw;
    return platformsRaw.filter((p) => (p.name || "").toLowerCase().includes(q));
  }, [platformsRaw, sourceFilter]);

  const { data: roomsData, isFetching: roomsFetching } = useQuery({
    queryKey: ["admin", "rooms", "new-res", roomSearch],
    queryFn: () => getAdminRooms({ search: roomSearch.trim() || undefined, page_size: 80, page: 1 }),
    enabled: visible,
  });
  const rooms = (roomsData?.results ?? []) as RoomRow[];

  const pricingPreview = useMemo(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn) return null;
    const nights = Math.max(1, differenceInCalendarDays(checkOut, checkIn));
    const room = rooms.find((x) => x.id === roomId);
    const raw = room?.websites_price_per_night ?? room?.price_per_night;
    const rate = raw != null && String(raw).trim() !== "" ? parseFloat(String(raw)) : NaN;
    const subtotal = !Number.isNaN(rate) ? rate * nights : NaN;
    const estimatedWithTax = !Number.isNaN(subtotal)
      ? Math.round(subtotal * (1 + DEFAULT_BOOKING_TAX_RATE) * 100) / 100
      : NaN;
    const manual = normalizeDecimalInput(totalPayment);
    const manualNum = manual ? parseFloat(manual) : NaN;
    const effectiveTotal =
      !Number.isNaN(manualNum) && manualNum > 0 ? manualNum : estimatedWithTax;
    const paidField = normalizeDecimalInput(paidNow);
    const paidFieldNum = paidField ? parseFloat(paidField) : 0;
    const paidAmount =
      markFullyPaid && effectiveTotal != null && !Number.isNaN(effectiveTotal)
        ? effectiveTotal
        : paidFieldNum;
    const balance =
      effectiveTotal != null && !Number.isNaN(effectiveTotal)
        ? Math.max(0, Math.round((effectiveTotal - (paidAmount || 0)) * 100) / 100)
        : NaN;
    return {
      nights,
      rate,
      subtotal,
      estimatedWithTax,
      effectiveTotal,
      paidAmount: paidAmount || 0,
      balance,
    };
  }, [checkIn, checkOut, roomId, rooms, totalPayment, paidNow, markFullyPaid]);

  const paymentScenario = useMemo((): "paid" | "partial" | "pending" | null => {
    if (!pricingPreview) return null;
    const total = pricingPreview.effectiveTotal;
    if (total == null || Number.isNaN(total) || total <= 0) return "pending";
    const paid = pricingPreview.paidAmount ?? 0;
    const balance = pricingPreview.balance;
    if (balance <= 0.005) return "paid";
    if (paid > 0.005) return "partial";
    return "pending";
  }, [pricingPreview]);

  useEffect(() => {
    if (!visible) return;
    setCheckIn(new Date());
    setCheckOut(addDays(new Date(), 1));
    setRoomPickerOpen(false);
  }, [visible]);

  useEffect(() => {
    if (!checkIn) return;
    setCheckOut((prev) => {
      if (!prev || prev <= checkIn) return addDays(checkIn, 1);
      return prev;
    });
  }, [checkIn]);

  const resetForm = useCallback(() => {
    setFirstName("");
    setLastName("");
    setEmail("");
    setPassport("");
    setPhoneDial(DEFAULT_COUNTRY.dialCode);
    setPhoneNational("");
    setRoomSearch("");
    setRoomId(null);
    setRoomLabel("");
    setRoomPickerOpen(false);
    setSourceFilter("");
    setPlatformId(null);
    setPlatformLabel("");
    setCheckIn(new Date());
    setCheckOut(addDays(new Date(), 1));
    setArrivalTime("");
    setGuestCount("1");
    setPaymentMethod(PAYMENT_OPTIONS[0].value);
    setTotalPayment("");
    setPaidNow("");
    setMarkFullyPaid(false);
    setNotes("");
    setTimeModalOpen(false);
    setTimeH(14);
    setTimeM(0);
  }, []);

  const mutation = useMutation({
    mutationFn: (body: AdminReservationCreateBody) => createAdminReservation(body),
    onSuccess: (r) => {
      onCreated(r);
      resetForm();
      onClose();
    },
    onError: (e) => {
      Alert.alert(labelFor("errors.server_error", "Something went wrong"), getErrorMessage(e));
    },
  });

  const buildPhoneE164 = () => {
    const dial = phoneDial.startsWith("+") ? phoneDial : `+${phoneDial.replace(/^\++/, "")}`;
    const digits = phoneNational.replace(/\D/g, "");
    return `${dial}${digits}`;
  };

  const onSubmit = () => {
    const fn = firstName.trim();
    const ln = lastName.trim();
    const pid = passport.trim();
    const gc = Math.max(1, parseInt(guestCount, 10) || 1);
    if (!fn || !ln) {
      Alert.alert(labelFor("common.error", "Error"), labelFor("reservations.new_guest_section", "Guest"));
      return;
    }
    if (pid.length < 5) {
      Alert.alert(
        labelFor("common.error", "Error"),
        labelFor("reservations.new_passport", "Passport / national ID")
      );
      return;
    }
    if (!roomId) {
      Alert.alert(labelFor("common.error", "Error"), labelFor("reservations.new_pick_room", "Choose a room"));
      return;
    }
    if (!platformId) {
      Alert.alert(labelFor("common.error", "Error"), labelFor("reservations.new_pick_source", "Select source"));
      return;
    }
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      Alert.alert(labelFor("common.error", "Error"), labelFor("reservations.field_check_out", "Check-out"));
      return;
    }
    const guest_phone = buildPhoneE164();
    if (guest_phone.replace(/\D/g, "").length < 8) {
      Alert.alert(
        labelFor("common.error", "Error"),
        labelFor("auth.guest_phone_invalid", "Enter a valid international phone number")
      );
      return;
    }

    const body: AdminReservationCreateBody = {
      room_id: roomId,
      check_in: format(checkIn, "yyyy-MM-dd"),
      check_out: format(checkOut, "yyyy-MM-dd"),
      platform_id: platformId,
      guest_first_name: fn,
      guest_last_name: ln,
      guest_phone,
      guest_id_number: pid,
      payment_method: paymentMethod,
      guest_count: gc,
      mark_fully_paid: markFullyPaid,
      confirmed: true,
    };
    const em = email.trim();
    if (em) body.guest_email = em;
    const at = arrivalTime.trim();
    if (at) body.check_in_time = at;
    const n = notes.trim();
    if (n) body.special_requests = n;
    const tp = normalizeDecimalInput(totalPayment);
    if (tp) body.total_payment = tp;

    const eff = pricingPreview?.effectiveTotal;
    if (eff != null && !Number.isNaN(eff)) {
      const paidNum = markFullyPaid ? eff : parseFloat(normalizeDecimalInput(paidNow)) || 0;
      if (paidNum > eff + 0.005) {
        Alert.alert(
          labelFor("common.error", "Error"),
          labelFor("reservations.new_err_paid_exceeds", "Amount paid cannot exceed the total for this stay.")
        );
        return;
      }
    }

    if (!markFullyPaid) {
      const ap = normalizeDecimalInput(paidNow);
      if (ap) body.actually_paid = ap;
    }

    mutation.mutate(body);
  };

  const busy = mutation.isPending;

  const pickRoom = (r: { id?: number; room_number?: string; room_name?: string }) => {
    const id = r.id;
    if (id == null) return;
    setRoomId(id);
    setRoomLabel(`${r.room_number ?? id}${r.room_name ? ` · ${r.room_name}` : ""}`);
    setRoomPickerOpen(false);
  };

  const openArrivalPicker = useCallback(() => {
    const m = arrivalTime.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (m) {
      setTimeH(Math.min(23, Math.max(0, parseInt(m[1], 10))));
      setTimeM(Math.min(59, Math.max(0, parseInt(m[2], 10))));
    } else {
      const d = new Date();
      setTimeH(d.getHours());
      setTimeM(d.getMinutes());
    }
    setTimeModalOpen(true);
  }, [arrivalTime]);

  const confirmArrivalPicker = () => {
    const hh = String(Math.min(23, Math.max(0, timeH))).padStart(2, "0");
    const mm = String(Math.min(59, Math.max(0, timeM))).padStart(2, "0");
    setArrivalTime(`${hh}:${mm}`);
    setTimeModalOpen(false);
  };

  const clearArrivalTime = () => {
    setArrivalTime("");
    setTimeModalOpen(false);
  };

  const taxPctLabel = Math.round(DEFAULT_BOOKING_TAX_RATE * 100);

  return (
    <>
      <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" />
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={styles.kb}
          >
            <View style={[styles.sheet, shadows.lg]}>
              <View style={styles.hero}>
                <View style={styles.heroMesh} />
                <View style={[styles.heroTop, { flexDirection: rowDir }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroEyebrow}>{labelFor("admin.new_reservation", "New reservation")}</Text>
                    <Text style={styles.heroTitle}>{labelFor("reservations.new_reservation_title", "Create reservation")}</Text>
                    <Text style={styles.heroSub}>
                      {labelFor("reservations.new_reservation_subtitle", "Walk-in or phone — one smooth flow.")}
                    </Text>
                  </View>
                  <Pressable onPress={onClose} hitSlop={14} style={styles.closeFab} accessibilityRole="button">
                    <MaterialCommunityIcons name="close" size={22} color={colors.white} />
                  </Pressable>
                </View>
              </View>

              <ScrollView
                contentContainerStyle={styles.body}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                nestedScrollEnabled={false}
              >
                <View style={styles.card}>
                  <View style={[styles.sectionTitleRow, { flexDirection: rowDir }]}>
                    <Text style={[styles.sectionLabel, styles.sectionLabelInRow]}>
                      {labelFor("reservations.new_guest_section", "Guest")}
                    </Text>
                    <FieldHint
                      labelFor={labelFor}
                      hintKey="reservations.new_hint_guest_section"
                      defaultHint="Enter the guest name as on ID, a valid phone with country code, and ID or passport (at least 5 characters). Email is optional."
                    />
                  </View>
                  <View style={[styles.row2, { flexDirection: rowDir }]}>
                    <View style={styles.col}>
                      <HintLabelRow
                        rowDir={rowDir}
                        labelText={labelFor("reservations.new_first_name", "First name")}
                        labelFor={labelFor}
                        hintKey="reservations.new_hint_first_name"
                        defaultHint="Legal first name; used on the booking and door list."
                      />
                      <Input
                        containerClassName="mb-3"
                        value={firstName}
                        onChangeText={setFirstName}
                        autoCapitalize="words"
                      />
                    </View>
                    <View style={styles.col}>
                      <HintLabelRow
                        rowDir={rowDir}
                        labelText={labelFor("reservations.new_last_name", "Last name")}
                        labelFor={labelFor}
                        hintKey="reservations.new_hint_last_name"
                        defaultHint="Legal family name as on passport or national ID."
                      />
                      <Input
                        containerClassName="mb-3"
                        value={lastName}
                        onChangeText={setLastName}
                        autoCapitalize="words"
                      />
                    </View>
                  </View>
                  <View style={{ marginBottom: spacing[2] }}>
                    <HintLabelRow
                      rowDir={rowDir}
                      labelText={labelFor("auth.phone", "Phone")}
                      labelFor={labelFor}
                      hintKey="reservations.new_hint_phone"
                      defaultHint="Pick country code and enter the rest without leading 0. The system stores E.164 format (e.g. +971…)."
                    />
                    <PhoneInput
                      dialCode={phoneDial}
                      onDialCodeChange={setPhoneDial}
                      value={phoneNational}
                      onChangeText={setPhoneNational}
                    />
                  </View>
                  <HintLabelRow
                    rowDir={rowDir}
                    labelText={labelFor("reservations.new_email_optional", "Email (optional)")}
                    labelFor={labelFor}
                    hintKey="reservations.new_hint_email"
                    defaultHint="If provided, we may create or match a guest account. Do not use a staff email."
                  />
                  <Input
                    containerClassName="mb-3"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  <HintLabelRow
                    rowDir={rowDir}
                    labelText={labelFor("reservations.new_passport", "Passport / national ID")}
                    labelFor={labelFor}
                    hintKey="reservations.new_hint_passport"
                    defaultHint="ID or passport number (minimum 5 characters) for registration and compliance."
                  />
                  <Input value={passport} onChangeText={setPassport} />
                </View>

                <View style={[styles.card, styles.cardLift]}>
                  <View style={[styles.sectionTitleRow, { flexDirection: rowDir }]}>
                    <Text style={styles.sectionLabel}>{labelFor("reservations.new_stay_section", "Stay")}</Text>
                    <FieldHint
                      labelFor={labelFor}
                      hintKey="reservations.new_hint_stay_section"
                      defaultHint="Choose an available room, booking source, dates, and guest count. Total price uses the room nightly rate and tax unless you override it below."
                    />
                  </View>

                  <HintLabelRow
                    rowDir={rowDir}
                    labelText={labelFor("reservations.new_room", "Room")}
                    labelFor={labelFor}
                    hintKey="reservations.new_hint_room"
                    defaultHint="Only rooms that are available for the selected dates appear. Search by number or name in the picker."
                  />
                  <Pressable
                    onPress={() => setRoomPickerOpen(true)}
                    style={[styles.roomTrigger, roomId ? styles.roomTriggerOn : undefined]}
                    accessibilityRole="button"
                  >
                    <MaterialCommunityIcons name="door-open" size={22} color={roomId ? colors.primary : colors.gray600} />
                    <Text
                      style={[styles.roomTriggerText, !roomId && styles.roomTriggerPlaceholder]}
                      numberOfLines={2}
                    >
                      {roomLabel || labelFor("reservations.new_pick_room", "Choose a room")}
                    </Text>
                    <MaterialCommunityIcons name="chevron-right" size={22} color={colors.gray500} />
                  </Pressable>

                  <HintLabelRow
                    rowDir={rowDir}
                    labelText={labelFor("reservations.new_source", "Reservation source")}
                    labelFor={labelFor}
                    hintKey="reservations.new_hint_source"
                    defaultHint="Type below to filter chips. Tap a chip to select — your choice appears in the highlighted row."
                  />
                  <TextInput
                    style={styles.searchInput}
                    value={sourceFilter}
                    onChangeText={setSourceFilter}
                    placeholder={labelFor("reservations.new_source_filter_ph", "Type to filter sources…")}
                    placeholderTextColor={colors.gray500}
                  />
                  <View style={[styles.sourceSelectedRow, platformId != null ? styles.roomTriggerOn : undefined]}>
                    <MaterialCommunityIcons
                      name="tag-outline"
                      size={22}
                      color={platformId != null ? colors.primary : colors.gray600}
                    />
                    <Text
                      style={[styles.roomTriggerText, platformId == null && styles.roomTriggerPlaceholder]}
                      numberOfLines={2}
                    >
                      {platformLabel ||
                        labelFor("reservations.new_source_selected_ph", "Selected source appears here — tap a chip")}
                    </Text>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.platformScroll}
                  >
                    {platformsLoading ? (
                      <ActivityIndicator color={colors.primary} style={{ padding: spacing[3] }} />
                    ) : (
                      platforms.map((p) => {
                        const active = platformId === p.id;
                        return (
                          <Pressable
                            key={p.id}
                            onPress={() => {
                              setPlatformId(p.id);
                              setPlatformLabel(p.name ?? "");
                            }}
                            style={[styles.chip, active && styles.chipOn]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextOn]} numberOfLines={1}>
                              {p.name}
                            </Text>
                          </Pressable>
                        );
                      })
                    )}
                  </ScrollView>
                  <View style={[styles.row2, { flexDirection: rowDir, marginTop: spacing[3] }]}>
                    <View style={styles.col}>
                      <HintLabelRow
                        rowDir={rowDir}
                        labelText={labelFor("reservations.new_check_in", "Check-in date")}
                        labelFor={labelFor}
                        hintKey="reservations.new_hint_check_in"
                        defaultHint="First night of the stay. Check-out must be the day after the last night."
                      />
                      <DatePicker value={checkIn} onChange={(d) => setCheckIn(d)} />
                    </View>
                    <View style={styles.col}>
                      <HintLabelRow
                        rowDir={rowDir}
                        labelText={labelFor("reservations.new_check_out", "Check-out date")}
                        labelFor={labelFor}
                        hintKey="reservations.new_hint_check_out"
                        defaultHint="Departure morning; must be after check-in (at least one night)."
                      />
                      <DatePicker
                        value={checkOut}
                        onChange={(d) => setCheckOut(d)}
                        minimumDate={checkIn ? addDays(checkIn, 1) : undefined}
                      />
                    </View>
                  </View>
                  <HintLabelRow
                    rowDir={rowDir}
                    labelText={labelFor("reservations.new_arrival_time", "Arrival time (optional)")}
                    labelFor={labelFor}
                    hintKey="reservations.new_hint_arrival"
                    defaultHint="Expected arrival in 24h format (HH:MM). Used for reception planning only."
                  />
                  <View style={{ marginBottom: spacing[3] }}>
                    <Pressable
                      onPress={openArrivalPicker}
                      style={[styles.timeTrigger, arrivalTime ? styles.roomTriggerOn : undefined]}
                      accessibilityRole="button"
                    >
                      <MaterialCommunityIcons
                        name="clock-outline"
                        size={22}
                        color={arrivalTime ? colors.primary : colors.gray600}
                      />
                      <Text
                        style={[styles.roomTriggerText, !arrivalTime && styles.roomTriggerPlaceholder]}
                        numberOfLines={1}
                      >
                        {arrivalTime ||
                          labelFor("reservations.new_time_tap_to_set", "Tap to set arrival time")}
                      </Text>
                      <MaterialCommunityIcons name="chevron-down" size={22} color={colors.gray500} />
                    </Pressable>
                    {arrivalTime ? (
                      <Pressable onPress={clearArrivalTime} style={styles.clearTimeLink}>
                        <Text style={styles.clearTimeText}>
                          {labelFor("reservations.new_clear_time", "Clear time")}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <HintLabelRow
                    rowDir={rowDir}
                    labelText={labelFor("reservations.new_guests_count", "Guests")}
                    labelFor={labelFor}
                    hintKey="reservations.new_hint_guests"
                    defaultHint="Number of people staying. Cannot exceed the room capacity."
                  />
                  <Input value={guestCount} onChangeText={setGuestCount} keyboardType="number-pad" />
                </View>

                <View style={[styles.card, styles.cardLift]}>
                  <View style={[styles.sectionTitleRow, { flexDirection: rowDir }]}>
                    <Text style={[styles.sectionLabel, styles.sectionLabelInRow]}>
                      {labelFor("reservations.new_finance_section", "Pricing & payment")}
                    </Text>
                    <FieldHint
                      labelFor={labelFor}
                      hintKey="reservations.new_hint_finance_section"
                      defaultHint="Total defaults to room rate × nights + tax. You can override the total. Record what the guest pays now; balance due updates automatically."
                    />
                  </View>

                  {pricingPreview && !Number.isNaN(pricingPreview.nights) ? (
                    <View style={styles.paySummary}>
                      {paymentScenario ? (
                        <View style={[styles.payScenarioRow, { flexDirection: rowDir }]}>
                          <Text style={styles.paySummaryLabel}>
                            {labelFor("reservations.new_payment_scenario", "Payment status")}
                          </Text>
                          <View
                            style={[
                              styles.payScenarioBadge,
                              paymentScenario === "paid" && styles.payScenarioPaid,
                              paymentScenario === "partial" && styles.payScenarioPartial,
                              paymentScenario === "pending" && styles.payScenarioPending,
                            ]}
                          >
                            <Text style={styles.payScenarioBadgeText}>
                              {paymentScenario === "paid"
                                ? labelFor("reservations.new_pay_status_paid", "Paid in full")
                                : paymentScenario === "partial"
                                  ? labelFor("reservations.new_pay_status_partial", "Partially paid")
                                  : labelFor("reservations.new_pay_status_pending", "Payment pending")}
                            </Text>
                          </View>
                        </View>
                      ) : null}
                      <View style={[styles.paySummaryRow, { flexDirection: rowDir }]}>
                        <Text style={styles.paySummaryLabel}>
                          {labelFor("reservations.new_summary_nights", "Nights")}
                        </Text>
                        <Text style={styles.paySummaryValue}>{pricingPreview.nights}</Text>
                      </View>
                      {!Number.isNaN(pricingPreview.rate) ? (
                        <View style={[styles.paySummaryRow, { flexDirection: rowDir }]}>
                          <Text style={styles.paySummaryLabel}>
                            {labelFor("reservations.new_summary_rate", "Nightly rate")}
                          </Text>
                          <Text style={styles.paySummaryValue}>{formatMoney(pricingPreview.rate)}</Text>
                        </View>
                      ) : null}
                      {!Number.isNaN(pricingPreview.subtotal) ? (
                        <View style={[styles.paySummaryRow, { flexDirection: rowDir }]}>
                          <Text style={styles.paySummaryLabel}>
                            {labelFor("reservations.new_summary_subtotal", "Room subtotal")}
                          </Text>
                          <Text style={styles.paySummaryValue}>{formatMoney(pricingPreview.subtotal)}</Text>
                        </View>
                      ) : null}
                      {!Number.isNaN(pricingPreview.estimatedWithTax) ? (
                        <View style={[styles.paySummaryRow, { flexDirection: rowDir }]}>
                          <Text style={styles.paySummaryLabel}>
                            {labelFor(
                              "reservations.new_summary_with_tax",
                              `Estimated with tax (${taxPctLabel}%)`
                            )}
                          </Text>
                          <Text style={styles.paySummaryValue}>{formatMoney(pricingPreview.estimatedWithTax)}</Text>
                        </View>
                      ) : null}
                      <View style={[styles.paySummaryRow, styles.paySummaryStrong, { flexDirection: rowDir }]}>
                        <Text style={styles.paySummaryLabelStrong}>
                          {labelFor("reservations.new_effective_total", "Total for stay")}
                        </Text>
                        <Text style={styles.paySummaryValueStrong}>
                          {formatMoney(pricingPreview.effectiveTotal)}
                        </Text>
                      </View>
                      <View style={[styles.paySummaryRow, { flexDirection: rowDir }]}>
                        <Text style={styles.paySummaryLabel}>
                          {labelFor("reservations.new_amount_paid_now", "Paid now")}
                        </Text>
                        <Text style={styles.paySummaryValue}>
                          {markFullyPaid
                            ? formatMoney(pricingPreview.effectiveTotal)
                            : formatMoney(pricingPreview.paidAmount)}
                        </Text>
                      </View>
                      <View style={[styles.paySummaryRow, { flexDirection: rowDir }]}>
                        <Text style={styles.paySummaryLabel}>
                          {labelFor("reservations.new_balance_due", "Balance due")}
                        </Text>
                        <Text
                          style={[
                            styles.paySummaryValue,
                            pricingPreview.balance > 0 ? styles.paySummaryWarn : styles.paySummaryOk,
                          ]}
                        >
                          {formatMoney(pricingPreview.balance)}
                        </Text>
                      </View>
                    </View>
                  ) : (
                    <Text style={styles.paySummaryHint}>
                      {labelFor(
                        "reservations.new_summary_need_dates_room",
                        "Select room and dates to see price breakdown."
                      )}
                    </Text>
                  )}

                  <HintLabelRow
                    rowDir={rowDir}
                    labelText={labelFor("reservations.new_total_override", "Total override (optional)")}
                    labelFor={labelFor}
                    hintKey="reservations.new_hint_total"
                    defaultHint="Leave empty to use the estimated total from room rate, nights, and tax. Enter a number only if you agree a different total with the guest."
                  />
                  <Input
                    containerClassName="mb-3"
                    value={totalPayment}
                    onChangeText={setTotalPayment}
                    placeholder={labelFor("reservations.new_total_hint", "Leave empty to use room rate + tax")}
                    keyboardType="decimal-pad"
                  />

                  <HintLabelRow
                    rowDir={rowDir}
                    labelText={labelFor("reservations.new_paid_now_field", "Amount paid now")}
                    labelFor={labelFor}
                    hintKey="reservations.new_hint_paid_now"
                    defaultHint="Cash or card taken today. Ignored if “Mark as fully paid” is checked. Must not exceed the total."
                  />
                  <Input
                    containerClassName="mb-3"
                    value={paidNow}
                    onChangeText={setPaidNow}
                    placeholder={labelFor("reservations.new_paid_now_placeholder", "0.00")}
                    keyboardType="decimal-pad"
                    editable={!markFullyPaid}
                  />

                  <Text style={[styles.inputLabel, { marginBottom: spacing[2] }]}>
                    {labelFor("reservations.new_payment_method", "Payment method")}
                  </Text>
                  <View style={[styles.payRow, { flexDirection: rowDir }]}>
                    {PAYMENT_OPTIONS.map((o) => {
                      const active = paymentMethod === o.value;
                      const lab = labelFor(o.labelKey, o.label);
                      return (
                        <Pressable
                          key={o.value}
                          onPress={() => setPaymentMethod(o.value)}
                          style={[styles.payChip, active && styles.payChipOn]}
                        >
                          <Text style={[styles.payChipText, active && styles.payChipTextOn]} numberOfLines={1}>
                            {lab}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Pressable
                    style={[styles.toggleRow, { flexDirection: rowDir }]}
                    onPress={() => {
                      setMarkFullyPaid((m) => {
                        const next = !m;
                        if (next) setPaidNow("");
                        return next;
                      });
                    }}
                  >
                    <MaterialCommunityIcons
                      name={markFullyPaid ? "checkbox-marked" : "checkbox-blank-outline"}
                      size={22}
                      color={markFullyPaid ? colors.primary : colors.gray600}
                    />
                    <Text style={styles.toggleText}>{labelFor("reservations.new_mark_paid", "Mark as fully paid")}</Text>
                  </Pressable>
                </View>

                <View style={styles.card}>
                  <HintLabelRow
                    rowDir={rowDir}
                    labelText={labelFor("reservations.new_notes", "Notes (optional)")}
                    labelFor={labelFor}
                    hintKey="reservations.new_hint_notes"
                    defaultHint="Special requests, late arrival, preferences — visible to staff on the reservation."
                  />
                  <Input value={notes} onChangeText={setNotes} multiline />
                </View>

                <View style={[styles.footer, { flexDirection: rowDir }]}>
                  <Button title={labelFor("common.cancel", "Cancel")} variant="outline" onPress={onClose} disabled={busy} />
                  <Button
                    title={labelFor("reservations.new_submit", "Create reservation")}
                    onPress={onSubmit}
                    disabled={busy}
                    style={styles.submitBtn}
                  />
                </View>
                {busy ? (
                  <ActivityIndicator style={{ marginBottom: spacing[4] }} color={colors.primary} />
                ) : null}
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      <Modal visible={timeModalOpen} animationType="fade" transparent onRequestClose={() => setTimeModalOpen(false)}>
        <View style={styles.pickerBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setTimeModalOpen(false)} />
          <View style={[styles.timePickerSheet, shadows.lg]}>
            <Text style={styles.pickerTitle}>{labelFor("reservations.new_arrival_time", "Arrival time (optional)")}</Text>
            <View style={[styles.timePickRow, { flexDirection: rowDir }]}>
              <View style={styles.timePickCol}>
                <Text style={styles.timePickLabel}>{labelFor("reservations.new_time_hour", "Hour")}</Text>
                <View style={styles.pickerWheel}>
                  <Picker selectedValue={timeH} onValueChange={(v) => setTimeH(Number(v))}>
                    {Array.from({ length: 24 }, (_, h) => (
                      <Picker.Item key={h} label={String(h).padStart(2, "0")} value={h} />
                    ))}
                  </Picker>
                </View>
              </View>
              <View style={styles.timePickCol}>
                <Text style={styles.timePickLabel}>{labelFor("reservations.new_time_minute", "Minute")}</Text>
                <View style={styles.pickerWheel}>
                  <Picker selectedValue={timeM} onValueChange={(v) => setTimeM(Number(v))}>
                    {Array.from({ length: 60 }, (_, m) => (
                      <Picker.Item key={m} label={String(m).padStart(2, "0")} value={m} />
                    ))}
                  </Picker>
                </View>
              </View>
            </View>
            <View style={[styles.timeModalActions, { flexDirection: rowDir }]}>
              <Button
                title={labelFor("common.cancel", "Cancel")}
                variant="outline"
                onPress={() => setTimeModalOpen(false)}
              />
              <Button title={labelFor("reservations.new_clear_time", "Clear time")} variant="outline" onPress={clearArrivalTime} />
              <Button title={labelFor("common.confirm", "Confirm")} onPress={confirmArrivalPicker} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Nested picker: avoids ScrollView overflow / z-index bugs on web (list no longer paints over the form). */}
      <Modal
        visible={roomPickerOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setRoomPickerOpen(false)}
      >
        <View style={styles.pickerBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setRoomPickerOpen(false)} />
          <View style={[styles.pickerSheet, shadows.lg]}>
            <View style={[styles.pickerHeader, { flexDirection: rowDir }]}>
              <Text style={styles.pickerTitle}>{labelFor("reservations.new_pick_room", "Choose a room")}</Text>
              <Pressable onPress={() => setRoomPickerOpen(false)} hitSlop={12} accessibilityRole="button">
                <MaterialCommunityIcons name="close" size={24} color={colors.gray700} />
              </Pressable>
            </View>
            <TextInput
              style={styles.pickerSearch}
              value={roomSearch}
              onChangeText={setRoomSearch}
              placeholder={labelFor("reservations.room_search_ph", "Number or name")}
              placeholderTextColor={colors.gray500}
            />
            <View style={styles.pickerListWrap}>
              {roomsFetching ? (
                <ActivityIndicator color={colors.primary} style={{ padding: spacing[4] }} />
              ) : (
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  style={styles.pickerScroll}
                  nestedScrollEnabled
                >
                  {rooms.map((r: { id?: number; room_number?: string; room_name?: string }) => {
                    const id = r.id;
                    if (id == null) return null;
                    const active = roomId === id;
                    return (
                      <Pressable
                        key={id}
                        onPress={() => pickRoom(r)}
                        style={[styles.pickerRow, active && styles.pickerRowOn]}
                      >
                        <MaterialCommunityIcons
                          name="door"
                          size={18}
                          color={active ? colors.primary : colors.gray600}
                        />
                        <Text style={[styles.pickerRowText, active && styles.pickerRowTextOn]}>
                          {r.room_number ?? id}
                          {r.room_name ? ` · ${r.room_name}` : ""}
                        </Text>
                        {active ? (
                          <MaterialCommunityIcons name="check-circle" size={20} color={colors.primary} />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.5)",
  },
  kb: {
    width: "100%",
    maxHeight: "92%",
  },
  sheet: {
    backgroundColor: colors.gray50,
    borderTopLeftRadius: radius["2xl"] ?? 24,
    borderTopRightRadius: radius["2xl"] ?? 24,
    maxHeight: "92%",
    overflow: "hidden",
  },
  hero: {
    backgroundColor: colors.primaryDark,
    paddingBottom: spacing[5],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[5],
    overflow: "hidden",
  },
  heroMesh: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.12,
    backgroundColor: "transparent",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.25)",
  },
  heroTop: { alignItems: "flex-start", gap: spacing[2] },
  heroEyebrow: {
    ...typography.xs,
    color: "rgba(255,255,255,0.88)",
    fontWeight: "800",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  heroTitle: { ...typography["3xl"], color: colors.white, fontWeight: "800" },
  heroSub: { ...typography.sm, color: "rgba(255,255,255,0.9)", marginTop: 6, maxWidth: 560 },
  closeFab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
  },
  body: { padding: spacing[4], paddingBottom: spacing[16], gap: spacing[3] },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg ?? 12,
    padding: spacing[4],
    borderWidth: 1,
    borderColor: colors.border,
    ...(IS_WEB ? ({ boxShadow: "0 12px 40px rgba(15,23,42,0.06)" } as object) : {}),
  },
  cardLift: {
    ...(IS_WEB ? { zIndex: 1, position: "relative" as const } : { elevation: 2 }),
  },
  sectionTitleRow: {
    alignItems: "center",
    gap: spacing[2],
    marginBottom: spacing[3],
    flexWrap: "wrap",
  },
  sectionLabel: {
    ...typography.sm,
    fontWeight: "800",
    color: colors.gray900,
    letterSpacing: 0.4,
    marginBottom: spacing[3],
  },
  sectionLabelInRow: { marginBottom: 0, flexShrink: 1 },
  hintLabelRow: {
    alignItems: "center",
    gap: spacing[2],
    marginBottom: spacing[1],
    flexWrap: "wrap",
  },
  row2: { gap: spacing[3], alignItems: "stretch" },
  col: { flex: 1, minWidth: 0 },
  inputLabel: { ...typography.sm, fontWeight: "600", color: colors.gray700, marginBottom: spacing[1] },
  searchInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md ?? 10,
    paddingHorizontal: spacing[3],
    paddingVertical: Platform.OS === "web" ? 10 : 12,
    ...typography.sm,
    color: colors.gray900,
    marginBottom: spacing[2],
    backgroundColor: colors.gray50,
  },
  platformScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    paddingVertical: spacing[1],
    flexWrap: "nowrap",
  },
  chip: {
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    maxWidth: 220,
  },
  chipOn: { borderColor: colors.primary, backgroundColor: "rgba(30, 64, 175, 0.08)" },
  chipText: { ...typography.sm, color: colors.gray800 },
  chipTextOn: { color: colors.primaryDark, fontWeight: "800" },
  sourceSelectedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[3],
    borderRadius: radius.lg ?? 12,
    borderWidth: 1.5,
    borderColor: colors.borderInput,
    backgroundColor: colors.gray50,
    minHeight: 52,
    marginBottom: spacing[2],
  },
  payScenarioRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
    marginBottom: spacing[2],
    flexWrap: "wrap",
  },
  payScenarioBadge: {
    paddingVertical: 4,
    paddingHorizontal: spacing[3],
    borderRadius: 999,
    borderWidth: 1,
  },
  payScenarioBadgeText: { ...typography.xs, fontWeight: "800", color: colors.gray900 },
  payScenarioPaid: {
    backgroundColor: "rgba(22, 163, 74, 0.12)",
    borderColor: "rgba(22, 163, 74, 0.45)",
  },
  payScenarioPartial: {
    backgroundColor: "rgba(234, 179, 8, 0.15)",
    borderColor: "rgba(202, 138, 4, 0.5)",
  },
  payScenarioPending: {
    backgroundColor: "rgba(59, 130, 246, 0.1)",
    borderColor: "rgba(37, 99, 235, 0.35)",
  },
  roomTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[3],
    borderRadius: radius.lg ?? 12,
    borderWidth: 1.5,
    borderColor: colors.borderInput,
    backgroundColor: colors.gray50,
    minHeight: 52,
  },
  roomTriggerOn: {
    borderColor: colors.primary,
    backgroundColor: "rgba(30, 64, 175, 0.06)",
  },
  roomTriggerText: { ...typography.sm, color: colors.gray900, flex: 1, fontWeight: "600" },
  roomTriggerPlaceholder: { color: colors.gray500, fontWeight: "500" },
  timeTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[3],
    borderRadius: radius.lg ?? 12,
    borderWidth: 1.5,
    borderColor: colors.borderInput,
    backgroundColor: colors.gray50,
    minHeight: 52,
  },
  clearTimeLink: { marginTop: spacing[1], alignSelf: "flex-start" },
  clearTimeText: { ...typography.sm, color: colors.primary, fontWeight: "700" },
  paySummary: {
    borderRadius: radius.md ?? 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.gray50,
    padding: spacing[3],
    marginBottom: spacing[3],
    gap: spacing[1],
  },
  paySummaryRow: { justifyContent: "space-between", alignItems: "center", gap: spacing[2] },
  paySummaryStrong: {
    marginTop: spacing[1],
    paddingTop: spacing[2],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  paySummaryLabel: { ...typography.sm, color: colors.gray600, flex: 1 },
  paySummaryValue: { ...typography.sm, color: colors.gray900, fontWeight: "600" },
  paySummaryLabelStrong: { ...typography.sm, color: colors.gray900, fontWeight: "800", flex: 1 },
  paySummaryValueStrong: { ...typography.sm, color: colors.primaryDark, fontWeight: "800" },
  paySummaryHint: { ...typography.sm, color: colors.gray600, marginBottom: spacing[3] },
  paySummaryWarn: { color: colors.error },
  paySummaryOk: { color: colors.gray700 },
  payRow: { flexWrap: "wrap", gap: spacing[2], marginTop: spacing[2], marginBottom: spacing[2] },
  payChip: {
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
    borderRadius: radius.md ?? 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  payChipOn: { borderColor: colors.primary, backgroundColor: "rgba(30, 64, 175, 0.07)" },
  payChipText: { ...typography.sm, color: colors.gray800 },
  payChipTextOn: { color: colors.primary, fontWeight: "800" },
  toggleRow: { alignItems: "center", gap: spacing[2], marginVertical: spacing[1] },
  toggleText: { ...typography.sm, color: colors.gray800, flex: 1 },
  footer: { gap: spacing[3], marginTop: spacing[2], alignItems: "center", justifyContent: "flex-end" },
  submitBtn: { minWidth: 200 },

  pickerBackdrop: {
    flex: 1,
    justifyContent: "center",
    padding: spacing[4],
    backgroundColor: "rgba(15, 23, 42, 0.55)",
  },
  pickerSheet: {
    backgroundColor: colors.white,
    borderRadius: radius.xl ?? 16,
    maxHeight: IS_WEB ? 480 : 440,
    overflow: "hidden",
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
  },
  pickerHeader: {
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pickerTitle: { ...typography.lg, fontWeight: "800", color: colors.gray900, flex: 1 },
  pickerSearch: {
    margin: spacing[3],
    marginBottom: 0,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md ?? 10,
    paddingHorizontal: spacing[3],
    paddingVertical: Platform.OS === "web" ? 10 : 12,
    ...typography.sm,
    color: colors.gray900,
  },
  pickerListWrap: {
    maxHeight: IS_WEB ? 360 : 320,
    marginTop: spacing[3],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pickerScroll: {
    flexGrow: 0,
  },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pickerRowOn: { backgroundColor: "rgba(30, 64, 175, 0.06)" },
  pickerRowText: { ...typography.sm, color: colors.gray800, flex: 1 },
  pickerRowTextOn: { color: colors.primaryDark, fontWeight: "700" },

  timePickerSheet: {
    backgroundColor: colors.white,
    borderRadius: radius.xl ?? 16,
    padding: spacing[4],
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
  },
  timePickRow: { gap: spacing[3], marginVertical: spacing[2] },
  timePickCol: { flex: 1, minWidth: 120 },
  timePickLabel: { ...typography.xs, fontWeight: "700", color: colors.gray600, marginBottom: spacing[1] },
  pickerWheel: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md ?? 10,
    overflow: "hidden",
    maxHeight: 200,
  },
  timeModalActions: { flexWrap: "wrap", gap: spacing[2], justifyContent: "flex-end", marginTop: spacing[2] },
});
