/**
 * Filter drawer: collapsible Room Type, Price Range, Bedrooms, Bathrooms, Amenities, Availability. Apply/Clear.
 */
import React, { useState } from "react";

import { View, Text, Pressable, TextInput, I18nManager, StyleSheet } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { Modal, Button, DatePicker } from "@/components/ui";
import { useRoomsFiltersStore, type RoomTypeKey } from "@/store/roomsStore";
import { toYmdLocal } from "@/utils/dateYmd";

import { FilterSection } from "./FilterSection";

const ROOM_TYPES: RoomTypeKey[] = ["apartment", "suite", "room", "studio"];
const AMENITY_KEYS = ["wifi", "ac", "tv", "security", "housekeeping", "parking", "gym", "pool"];
const BEDROOMS = [1, 2, 3, 4];
const BATHROOMS = [1, 2, 3];

export interface FilterDrawerProps {
  visible: boolean;
  onClose: () => void;
  onApply?: () => void;
}

export function FilterDrawer({ visible, onClose, onApply }: FilterDrawerProps) {
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;

  const {
    roomTypes,
    toggleRoomType,
    priceMin,
    priceMax,
    setPriceRange,
    bedroomCounts = [],
    bathroomCounts = [],
    toggleBedroom,
    toggleBathroom,
    amenityIds,
    toggleAmenity,
    checkIn,
    checkOut,
    setCheckIn,
    setCheckOut,
    adults,
    children,
    setAdults,
    setChildren,
    clearFilters,
  } = useRoomsFiltersStore();

  const checkInDate = checkIn ? new Date(checkIn) : new Date();
  const checkOutDate = checkOut
    ? new Date(checkOut)
    : (() => {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        return d;
      })();

  const handleApply = () => {
    onApply?.();
    onClose();
  };

  const handleClear = () => {
    clearFilters();
  };

  return (
    <Modal visible={visible} onClose={onClose} title={t("rooms.filters.title")} scrollable>
      <FilterSection title={t("rooms.filters.room_type")} defaultOpen>
        <View style={[styles.chips, isRTL && styles.chipsRTL]}>
          {ROOM_TYPES.map((type) => {
            const selected = roomTypes.includes(type);
            return (
              <Pressable
                key={type}
                onPress={() => toggleRoomType(type)}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                  {t(`rooms.types.${type}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </FilterSection>

      <FilterSection title={t("rooms.filters.price_range")} defaultOpen>
        <View style={[styles.row, isRTL && styles.rowRTL]}>
          <View style={styles.inputBlock}>
            <Text style={styles.label}>Min ($)</Text>
            <TextInput
              value={priceMin != null ? String(priceMin) : ""}
              onChangeText={(v) =>
                setPriceRange(v === "" ? null : parseInt(v, 10) || null, priceMax)
              }
              placeholder="0"
              keyboardType="number-pad"
              style={styles.input}
            />
          </View>
          <View style={styles.inputBlock}>
            <Text style={styles.label}>Max ($)</Text>
            <TextInput
              value={priceMax != null ? String(priceMax) : ""}
              onChangeText={(v) =>
                setPriceRange(priceMin, v === "" ? null : parseInt(v, 10) || null)
              }
              placeholder="500"
              keyboardType="number-pad"
              style={styles.input}
            />
          </View>
        </View>
      </FilterSection>

      <FilterSection title={t("rooms.filters.bedrooms")} defaultOpen>
        <View style={[styles.chips, isRTL && styles.chipsRTL]}>
          {BEDROOMS.map((n) => {
            const selected = bedroomCounts.includes(n);
            const label = n === 4 ? "4+" : String(n);
            return (
              <Pressable
                key={n}
                onPress={() => toggleBedroom(n)}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </FilterSection>

      <FilterSection title={t("rooms.filters.bathrooms")} defaultOpen>
        <View style={[styles.chips, isRTL && styles.chipsRTL]}>
          {BATHROOMS.map((n) => {
            const selected = bathroomCounts.includes(n);
            const label = n === 3 ? "3+" : String(n);
            return (
              <Pressable
                key={n}
                onPress={() => toggleBathroom(n)}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </FilterSection>

      <FilterSection title={t("home.amenities.title")}>
        <View style={[styles.chips, isRTL && styles.chipsRTL]}>
          {AMENITY_KEYS.map((key) => {
            const selected = amenityIds.includes(key);
            return (
              <Pressable
                key={key}
                onPress={() => toggleAmenity(key)}
                style={[styles.chip, styles.chipSm, selected && styles.chipSelected]}
              >
                <Text style={[styles.chipText, styles.chipTextSm, selected && styles.chipTextSelected]}>
                  {t(`amenities.${key}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </FilterSection>

      <FilterSection title={t("rooms.filters.check_availability")}>
        <DatePicker
          label={t("booking.check_in")}
          value={checkInDate}
          onChange={(d) => setCheckIn(toYmdLocal(d))}
          minimumDate={new Date()}
        />
        <DatePicker
          label={t("booking.check_out")}
          value={checkOutDate}
          onChange={(d) => setCheckOut(toYmdLocal(d))}
          minimumDate={checkInDate}
        />
        <View style={[styles.stepperRow, isRTL && styles.stepperRowRTL]}>
          <View style={styles.stepperBlock}>
            <Text style={styles.label}>{t("booking.adults")}</Text>
            <View style={[styles.stepper, isRTL && styles.stepperRTL]}>
              <Pressable onPress={() => setAdults(Math.max(0, adults - 1))} style={styles.stepperBtn}>
                <Text style={styles.stepperSymbol}>−</Text>
              </Pressable>
              <Text style={styles.stepperValue}>{adults}</Text>
              <Pressable onPress={() => setAdults(adults + 1)} style={styles.stepperBtn}>
                <Text style={styles.stepperSymbol}>+</Text>
              </Pressable>
            </View>
          </View>
          <View style={styles.stepperBlock}>
            <Text style={styles.label}>{t("booking.children")}</Text>
            <View style={[styles.stepper, isRTL && styles.stepperRTL]}>
              <Pressable onPress={() => setChildren(Math.max(0, children - 1))} style={styles.stepperBtn}>
                <Text style={styles.stepperSymbol}>−</Text>
              </Pressable>
              <Text style={styles.stepperValue}>{children}</Text>
              <Pressable onPress={() => setChildren(children + 1)} style={styles.stepperBtn}>
                <Text style={styles.stepperSymbol}>+</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </FilterSection>

      <View style={[styles.actions, isRTL && styles.actionsRTL]}>
        <Button
          title={t("rooms.filters.clear_all")}
          onPress={handleClear}
          variant="outline"
          className="flex-1"
        />
        <Button title={t("rooms.filters.apply")} onPress={handleApply} variant="primary" className="flex-1" />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chipsRTL: {
    flexDirection: "row-reverse",
  },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: "#d1d5db",
    backgroundColor: "#fff",
  },
  chipSm: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  chipSelected: {
    backgroundColor: "#1e40af",
    borderColor: "#1e40af",
  },
  chipText: {
    fontSize: 14,
    color: "#374151",
    fontWeight: "500",
  },
  chipTextSm: {
    fontSize: 13,
  },
  chipTextSelected: {
    color: "#fff",
  },
  row: {
    flexDirection: "row",
    gap: 12,
  },
  rowRTL: {
    flexDirection: "row-reverse",
  },
  inputBlock: {
    flex: 1,
  },
  label: {
    fontSize: 12,
    color: "#6b7280",
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#111827",
  },
  stepperRow: {
    flexDirection: "row",
    gap: 16,
    marginTop: 8,
  },
  stepperRowRTL: {
    flexDirection: "row-reverse",
  },
  stepperBlock: {
    flex: 1,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
  },
  stepperRTL: {
    flexDirection: "row-reverse",
  },
  stepperBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  stepperSymbol: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e40af",
  },
  stepperValue: {
    flex: 1,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "600",
    color: "#111827",
  },
  actions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
  },
  actionsRTL: {
    flexDirection: "row-reverse",
  },
});
