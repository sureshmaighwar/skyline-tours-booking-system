/**
 * Language switcher: supported LTR locales, scrollable sheet, persists to AsyncStorage,
 * updates i18n. RTL toggling removed (no RTL-only locales in this build).
 */
import React, { useState, useCallback, useMemo } from "react";

import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  I18nManager,
  Modal,
  ScrollView,
  type ViewStyle,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { colors, radius, spacing } from "@/components/ui/theme";
import { useTranslation } from "@/hooks/useTranslation";
import {
  changeLanguage as setI18nLanguage,
  setStoredLanguage,
  SUPPORTED_LANGUAGES,
  type SupportedLocale,
} from "@/i18n";

type Row = { code: SupportedLocale; native: string; flag: string };

const LOCALE_ROWS: Row[] = [
  { code: "en", native: "English", flag: "🇬🇧" },
  { code: "de", native: "Deutsch", flag: "🇩🇪" },
  { code: "fr", native: "Français", flag: "🇫🇷" },
  { code: "es", native: "Español", flag: "🇪🇸" },
  { code: "ko", native: "한국어", flag: "🇰🇷" },
  { code: "ja", native: "日本語", flag: "🇯🇵" },
  { code: "zh-Hans", native: "简体中文", flag: "🇨🇳" },
  { code: "da", native: "Dansk", flag: "🇩🇰" },
  { code: "el", native: "Ελληνικά", flag: "🇬🇷" },
  { code: "tr", native: "Türkçe", flag: "🇹🇷" },
  { code: "it", native: "Italiano", flag: "🇮🇹" },
  { code: "ru", native: "Русский", flag: "🇷🇺" },
];

const ROW_BY_CODE = Object.fromEntries(LOCALE_ROWS.map((r) => [r.code, r])) as Record<SupportedLocale, Row>;

type LanguageSwitcherProps = {
  /** Full-width field style (e.g. Settings page) — matches SettingsSelect trigger. */
  fullWidth?: boolean;
};

export function LanguageSwitcher({ fullWidth }: LanguageSwitcherProps) {
  const { t, language } = useTranslation();
  const [open, setOpen] = useState(false);

  const handleSelect = useCallback(
    async (locale: SupportedLocale) => {
      setOpen(false);
      if (locale === language) return;
      try {
        await setI18nLanguage(locale);
        await setStoredLanguage(locale, "manual");
        if (Platform.OS !== "web" && I18nManager.isRTL) {
          I18nManager.forceRTL(false);
        }
      } catch {
        /* storage may fail; UI still updated */
      }
    },
    [language]
  );

  const current = ROW_BY_CODE[language] ?? ROW_BY_CODE.en;
  const triggerLabel = fullWidth ? `${current.flag} ${current.native}` : `${current.flag} ${current.native}`;
  const isRtlLayout = I18nManager.isRTL;

  const a11yLanguageLabel = useMemo(
    () => t("nav.language", { defaultValue: "Language" }),
    [t]
  );

  return (
    <View style={[styles.wrap, fullWidth && styles.wrapFull]} collapsable={false}>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.trigger,
          fullWidth && styles.triggerField,
          pressed && styles.triggerPressed,
          fullWidth && pressed && styles.triggerFieldPressed,
          Platform.OS === "web" && fullWidth && styles.cursorPointer,
        ]}
        hitSlop={fullWidth ? undefined : { top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel={`${a11yLanguageLabel}: ${current.native}. Tap to change.`}
        accessibilityState={{ expanded: open }}
      >
        <Text style={[styles.triggerText, fullWidth && styles.triggerTextField]} numberOfLines={1}>
          {triggerLabel}
        </Text>
        {fullWidth ? (
          <MaterialCommunityIcons name="chevron-down" size={22} color={colors.gray600} />
        ) : (
          <Text style={styles.triggerChevron}>▼</Text>
        )}
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
        statusBarTranslucent
      >
        <Pressable
          style={[
            fullWidth ? styles.modalBackdropCentered : styles.modalBackdrop,
            !fullWidth && isRtlLayout && styles.modalBackdropRTL,
          ]}
          onPress={() => setOpen(false)}
          accessibilityLabel={t("common.close")}
        >
          <View
            style={[styles.dropdown, fullWidth && styles.dropdownSheet]}
            onStartShouldSetResponder={() => true}
          >
            <Text style={styles.sheetTitle}>{a11yLanguageLabel}</Text>
            <ScrollView
              style={styles.scrollList}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              showsVerticalScrollIndicator
            >
              {SUPPORTED_LANGUAGES.map((loc) => {
                const row = ROW_BY_CODE[loc];
                const selected = loc === language;
                return (
                  <Pressable
                    key={loc}
                    onPress={() => handleSelect(loc)}
                    style={({ pressed }) => [
                      styles.option,
                      selected && styles.optionActive,
                      pressed && styles.optionPressed,
                    ]}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected }}
                  >
                    <Text style={styles.optionFlag}>{row.flag}</Text>
                    <Text
                      style={[styles.optionText, selected && styles.optionTextActive]}
                      numberOfLines={2}
                    >
                      {row.native}
                    </Text>
                    {selected ? (
                      <MaterialCommunityIcons name="check" size={20} color="#1e40af" style={styles.checkIcon} />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "relative",
    zIndex: 1000,
  },
  wrapFull: {
    alignSelf: "stretch",
    width: "100%",
  },
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#f1f5f9",
    borderRadius: 8,
    minWidth: 56,
    minHeight: 44,
    justifyContent: "center",
    gap: 4,
    maxWidth: Platform.OS === "web" ? 200 : 160,
  },
  triggerField: {
    width: "100%",
    maxWidth: undefined,
    minHeight: 52,
    paddingHorizontal: spacing[4],
    paddingVertical: 12,
    justifyContent: "space-between",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.lg,
    minWidth: undefined,
  },
  triggerPressed: {
    backgroundColor: "#e2e8f0",
  },
  triggerFieldPressed: {
    backgroundColor: colors.gray50,
  },
  triggerText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1e40af",
    flexShrink: 1,
  },
  triggerTextField: {
    flex: 1,
    fontSize: 16,
    color: colors.gray900,
    fontWeight: "600",
  },
  triggerChevron: {
    fontSize: 10,
    color: "#1e40af",
  },
  cursorPointer: Platform.OS === "web" ? ({ cursor: "pointer" } as object) : {},
  modalBackdropCentered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing[5],
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    ...(Platform.OS === "web"
      ? ({
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: "100%",
          height: "100%",
          minHeight: "100vh",
        } as unknown as ViewStyle)
      : {}),
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.3)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
    paddingTop: 56,
    paddingRight: Platform.OS === "web" ? 200 : 16,
    ...(Platform.OS === "web"
      ? ({
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: "100%",
          minHeight: "100vh",
        } as unknown as ViewStyle)
      : {}),
  },
  modalBackdropRTL: {
    alignItems: "flex-start",
    paddingRight: 0,
    paddingLeft: Platform.OS === "web" ? 200 : 16,
  },
  dropdown: {
    backgroundColor: "#fff",
    borderRadius: 8,
    minWidth: 260,
    maxWidth: 340,
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 4px 12px rgba(0,0,0,0.15)", zIndex: 10001 }
      : { elevation: 8, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 8 }),
  },
  dropdownSheet: {
    width: "100%",
    maxWidth: 360,
    maxHeight: 520,
    borderRadius: radius.xl,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 24px 48px rgba(30, 58, 138, 0.18)" }
      : { elevation: 12 }),
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.gray900,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    paddingBottom: spacing[2],
  },
  scrollList: {
    maxHeight: Platform.OS === "web" ? 400 : 360,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 48,
    gap: 10,
  },
  optionActive: {
    backgroundColor: "#eff6ff",
  },
  optionPressed: {
    backgroundColor: "#dbeafe",
  },
  optionFlag: {
    fontSize: 20,
    width: 28,
    textAlign: "center",
  },
  optionText: {
    flex: 1,
    fontSize: 15,
    color: "#334155",
  },
  optionTextActive: {
    color: "#1e40af",
    fontWeight: "600",
  },
  checkIcon: {
    marginStart: 4,
  },
});
