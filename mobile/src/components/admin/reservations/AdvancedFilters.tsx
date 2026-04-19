import React, { useState } from "react";
import { View, Text, Pressable, Modal, StyleSheet, ScrollView, Platform } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import { Button, Input } from "@/components/ui";
import { colors, radius, spacing, typography } from "@/components/ui/theme";
import { getAdminRooms } from "@/services/admin.service";
import type { PaymentStatusFilter, ReservationListFilterState } from "@/types/adminReservations";

import { DateRangeFilter } from "./DateRangeFilter";

export interface AdvancedFiltersProps {
  filters: ReservationListFilterState;
  onChange: (patch: Partial<ReservationListFilterState>) => void;
  onClearDates: () => void;
  labelFor: (key: string, def: string) => string;
}

const PAYMENT_OPTIONS: { value: PaymentStatusFilter; label: string }[] = [
  { value: "", label: "Any" },
  { value: "paid", label: "Paid" },
  { value: "pending", label: "Pending" },
  { value: "refunded", label: "Refunded" },
];

export function AdvancedFilters({ filters, onChange, onClearDates, labelFor }: AdvancedFiltersProps) {
  const [open, setOpen] = useState(false);
  const [roomSearch, setRoomSearch] = useState("");
  const { data: roomsData } = useQuery({
    queryKey: ["admin", "rooms", "picker", roomSearch],
    queryFn: () => getAdminRooms({ search: roomSearch.trim() || undefined, page_size: 40, page: 1 }),
    enabled: open,
  });
  const rooms = roomsData?.results ?? [];

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => setOpen(true)}
        style={styles.trigger}
        accessibilityRole="button"
        accessibilityLabel={labelFor("reservations.advanced_filters", "Advanced filters")}
      >
        <MaterialCommunityIcons name="tune-variant" size={22} color={colors.primary} />
        <Text style={styles.triggerText}>{labelFor("reservations.advanced_filters", "Advanced filters")}</Text>
        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.gray500} />
      </Pressable>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{labelFor("reservations.advanced_filters", "Advanced filters")}</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={12} accessibilityRole="button">
                <MaterialCommunityIcons name="close" size={26} color={colors.gray700} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
              <DateRangeFilter
                checkInFrom={filters.checkInFrom}
                checkInTo={filters.checkInTo}
                checkOutFrom={filters.checkOutFrom}
                checkOutTo={filters.checkOutTo}
                onChange={(patch) => onChange(patch)}
                labelFor={labelFor}
              />
              <Button
                title={labelFor("reservations.clear_dates", "Clear dates")}
                variant="outline"
                size="sm"
                onPress={onClearDates}
                style={{ marginTop: spacing[2], alignSelf: "flex-start" }}
              />

              <Text style={[styles.sectionTitle, { marginTop: spacing[4] }]}>
                {labelFor("reservations.room_filter", "Room")}
              </Text>
              <Input
                label={labelFor("reservations.room_search", "Search rooms")}
                value={roomSearch}
                onChangeText={setRoomSearch}
                placeholder={labelFor("reservations.room_search_ph", "Number or name")}
              />
              <ScrollView style={styles.roomList} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                <Pressable
                  style={styles.roomRow}
                  onPress={() => {
                    onChange({ roomId: "" });
                  }}
                >
                  <Text style={styles.roomRowText}>{labelFor("reservations.any_room", "Any room")}</Text>
                </Pressable>
                {rooms.map((r: { id?: number; room_number?: string; room_name?: string }) => (
                  <Pressable
                    key={r.id}
                    style={[styles.roomRow, filters.roomId === String(r.id) && styles.roomRowOn]}
                    onPress={() => onChange({ roomId: String(r.id) })}
                  >
                    <Text style={styles.roomRowText}>
                      {r.room_number ?? r.id} {r.room_name ? `· ${r.room_name}` : ""}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <Text style={[styles.sectionTitle, { marginTop: spacing[4] }]}>
                {labelFor("reservations.payment_status", "Payment status")}
              </Text>
              <View style={styles.payRow}>
                {PAYMENT_OPTIONS.map((o) => {
                  const active = filters.paymentStatus === o.value;
                  return (
                    <Pressable
                      key={o.value || "any"}
                      onPress={() => onChange({ paymentStatus: o.value })}
                      style={[styles.payChip, active && styles.payChipOn]}
                    >
                      <Text style={[styles.payChipText, active && styles.payChipTextOn]}>{o.label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.note, { marginTop: spacing[4] }]}>
                {labelFor(
                  "reservations.advanced_note",
                  "Price range and guest count filters need API support; use search for guest details."
                )}
              </Text>

              <Button title={labelFor("common.done", "Done")} onPress={() => setOpen(false)} style={{ marginTop: spacing[4] }} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing[2] },
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    padding: spacing[3],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  triggerText: { flex: 1, ...typography.sm, fontWeight: "600", color: colors.gray900 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: Platform.OS === "web" ? "90%" : "88%",
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingBottom: spacing[6],
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sheetTitle: { ...typography.lg, fontWeight: "700", color: colors.gray900 },
  sheetBody: { padding: spacing[4], paddingBottom: spacing[10] },
  sectionTitle: { ...typography.sm, fontWeight: "700", color: colors.gray800 },
  roomList: { maxHeight: 200, marginTop: spacing[2] },
  roomRow: {
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[2],
    borderRadius: radius.md,
  },
  roomRowOn: { backgroundColor: colors.gray100 },
  roomRowText: { ...typography.sm, color: colors.gray900 },
  payRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2], marginTop: spacing[2] },
  payChip: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  payChipOn: { borderColor: colors.primary, backgroundColor: "#eff6ff" },
  payChipText: { ...typography.sm, fontWeight: "600", color: colors.gray700 },
  payChipTextOn: { color: colors.primary },
  note: { ...typography.xs, color: colors.gray600, lineHeight: 18 },
});
