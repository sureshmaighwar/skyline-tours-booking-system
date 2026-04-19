/**
 * Phone input with country/phone code picker. Uses @react-native-picker/picker
 * so the dropdown opens and shows all countries. RTL-aware.
 * Combine dialCode + digits to E.164 (e.g. +971…) before sending to the API.
 */
import React from "react";

import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Platform,
  I18nManager,
  type ViewStyle,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";

import { COUNTRIES, DEFAULT_COUNTRY } from "@/data/countries";

import { colors } from "./theme";

export interface PhoneInputProps {
  label?: string;
  value: string;
  dialCode: string;
  onDialCodeChange: (dialCode: string) => void;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string;
  editable?: boolean;
  accessibilityLabel?: string;
  containerStyle?: ViewStyle;
}

export function PhoneInput({
  label,
  value,
  dialCode,
  onDialCodeChange,
  onChangeText,
  placeholder,
  error,
  editable = true,
  accessibilityLabel,
  containerStyle,
}: PhoneInputProps) {
  const isRTL = I18nManager.isRTL;
  const isWeb = (Platform as any).OS === "web";
  const selectedCountry = COUNTRIES.find((c) => c.dialCode === dialCode) ?? DEFAULT_COUNTRY;

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text style={[styles.label, isRTL && styles.labelRTL]} accessibilityRole="text">
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.row,
          isRTL && styles.rowRTL,
          !!error && styles.rowError,
        ]}
      >
        <View style={[styles.pickerWrap, isRTL && styles.pickerWrapRTL, isWeb ? { pointerEvents: "box-none" as any } : undefined]}>
          <Picker
            selectedValue={selectedCountry.dialCode}
            onValueChange={(v) => {
              if (v != null && String(v).startsWith("+")) onDialCodeChange(String(v));
            }}
            style={styles.picker}
            itemStyle={Platform.OS === "ios" ? styles.pickerItem : undefined}
            enabled={editable}
            accessibilityLabel={accessibilityLabel ?? label ?? "Country code"}
            mode={Platform.OS === "android" || isWeb ? "dropdown" : "dialog"}
            dropdownIconColor="#6b7280"
            prompt={Platform.OS === "android" ? "Select country" : undefined}
          >
            {COUNTRIES.map((c) => (
              <Picker.Item
                key={c.code}
                label={`${c.name} (${c.dialCode})`}
                value={c.dialCode}
                color="#111827"
              />
            ))}
          </Picker>
          {!isWeb && (
            <View style={styles.pickerChevron} pointerEvents="none">
              <MaterialCommunityIcons name="chevron-down" size={20} color="#6b7280" />
            </View>
          )}
        </View>
        <TextInput
          style={[styles.input, isRTL && styles.inputRTL]}
          placeholder={placeholder}
          placeholderTextColor="#9ca3af"
          value={value}
          onChangeText={onChangeText}
          keyboardType="phone-pad"
          editable={editable}
          accessibilityLabel={accessibilityLabel ?? "Phone number"}
        />
        <View style={[styles.iconWrap, isRTL && styles.iconWrapRTL]}>
          <MaterialCommunityIcons name="phone-outline" size={20} color="#6b7280" />
        </View>
      </View>
      {error ? (
        <Text style={[styles.error, isRTL && styles.errorRTL]}>{error}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: "500",
    color: "#374151",
    marginBottom: 6,
  },
  labelRTL: {
    textAlign: "right",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#d1d5db",
    backgroundColor: "#fff",
    paddingHorizontal: 4,
  },
  rowRTL: {
    flexDirection: "row-reverse",
  },
  rowError: {
    borderColor: "#d32f2f",
  },
  pickerWrap: {
    minWidth: 160,
    height: 48,
    justifyContent: "center",
    paddingLeft: 8,
    paddingRight: 4,
    ...(Platform.OS === "web" && { cursor: "pointer" as any }),
  },
  pickerWrapRTL: {
    paddingLeft: 4,
    paddingRight: 8,
  },
  picker: {
    height: 48,
    marginHorizontal: -8,
    width: "100%",
    ...(Platform.OS === "web" && { minHeight: 48, minWidth: 140, cursor: "pointer" as any }),
  },
  pickerItem: {
    fontSize: 16,
  },
  pickerChevron: {
    position: "absolute",
    right: 8,
    top: 14,
    ...(Platform.OS === "ios" && { right: 12 }),
  },
  input: {
    flex: 1,
    height: 48,
    paddingVertical: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    color: "#111827",
  },
  inputRTL: {
    textAlign: "right",
  },
  iconWrap: {
    paddingHorizontal: 12,
  },
  iconWrapRTL: {
    paddingLeft: 12,
    paddingRight: 12,
  },
  error: {
    fontSize: 12,
    color: colors.error,
    marginTop: 4,
  },
  errorRTL: {
    textAlign: "right",
  },
});

export default PhoneInput;
