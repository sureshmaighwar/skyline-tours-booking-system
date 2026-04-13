/**
 * SearchBar: search icon, clear button, debounced onChange, optional cancel.
 */
import React, { useState, useCallback, useRef, useEffect } from "react";

import { View, TextInput, Pressable, Text, StyleSheet, I18nManager } from "react-native";

import { useTranslation } from "react-i18next";

import { colors, spacing, typography, radius } from "./theme";

export interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  onSearch?: (text: string) => void;
  placeholder?: string;
  debounceMs?: number;
  showCancel?: boolean;
  onCancel?: () => void;
  accessibilityLabel?: string;
}

export function SearchBar({
  value,
  onChangeText,
  onSearch,
  placeholder,
  debounceMs = 300,
  showCancel = false,
  onCancel,
  accessibilityLabel,
}: SearchBarProps) {
  const { t } = useTranslation();
  const [localValue, setLocalValue] = useState(value);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  const handleChange = useCallback(
    (text: string) => {
      setLocalValue(text);
      onChangeText(text);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        onSearch?.(text);
        debounceRef.current = null;
      }, debounceMs);
    },
    [onChangeText, onSearch, debounceMs]
  );

  const clear = useCallback(() => {
    setLocalValue("");
    onChangeText("");
    onSearch?.("");
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  }, [onChangeText, onSearch]);

  return (
    <View style={[styles.wrap, I18nManager.isRTL && styles.wrapRTL]}>
      <View style={[styles.inputWrap, I18nManager.isRTL && styles.inputWrapRTL]}>
        <Text style={[styles.searchIcon, I18nManager.isRTL && styles.searchIconRTL]}>🔍</Text>
        <TextInput
          value={localValue}
          onChangeText={handleChange}
          placeholder={placeholder ?? t("ui.search_placeholder")}
          placeholderTextColor={colors.gray500}
          style={[styles.input, I18nManager.isRTL && styles.inputRTL]}
          accessibilityLabel={accessibilityLabel ?? t("common.search")}
          accessibilityRole="search"
        />
        {localValue.length > 0 ? (
          <Pressable
            onPress={clear}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("ui.clear_search")}
            style={styles.clearBtn}
          >
            <Text style={styles.clearText}>✕</Text>
          </Pressable>
        ) : null}
      </View>
      {showCancel && (localValue.length > 0 || onCancel) ? (
        <Pressable
          onPress={() => {
            clear();
            onCancel?.();
          }}
          style={styles.cancelBtn}
          accessibilityRole="button"
          accessibilityLabel={t("ui.cancel_search")}
        >
          <Text style={styles.cancelText}>{t("common.cancel")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
  },
  wrapRTL: {
    flexDirection: "row-reverse",
  },
  inputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.gray300,
    borderRadius: radius.lg,
    backgroundColor: colors.gray50,
    minHeight: 44,
  },
  inputWrapRTL: {
    flexDirection: "row-reverse",
  },
  searchIcon: {
    fontSize: 18,
    marginLeft: spacing[4],
  },
  searchIconRTL: {
    marginLeft: 0,
    marginRight: spacing[4],
  },
  input: {
    flex: 1,
    ...typography.base,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
    color: colors.gray900,
  },
  inputRTL: {
    textAlign: "right",
  },
  clearBtn: {
    padding: spacing[2],
    marginRight: spacing[1],
  },
  clearText: {
    fontSize: 16,
    color: colors.gray500,
  },
  cancelBtn: {
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
  },
  cancelText: {
    ...typography.sm,
    color: colors.primary,
    fontWeight: "500",
  },
});

export default SearchBar;
