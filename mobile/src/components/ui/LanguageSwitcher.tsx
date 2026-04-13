/**
 * Language switcher: EN, AR, UR. Opens on click, persists to AsyncStorage,
 * updates i18n so all app text re-renders. RTL applied for Arabic.
 */
import React, { useState, useCallback } from "react";

import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  I18nManager,
  Modal,
} from "react-native";

import { useTranslation } from "@/hooks/useTranslation";
import {
  changeLanguage as setI18nLanguage,
  setStoredLanguage,
  SUPPORTED_LANGUAGES,
  type SupportedLocale,
} from "@/i18n";

const LABELS: Record<SupportedLocale, string> = {
  en: "EN",
  ar: "عربي",
  ur: "اردو",
};

// Backend set-language endpoint optional; language is persisted client-side only to avoid 404.

export function LanguageSwitcher() {
  const { language, changeLanguage: setLang } = useTranslation();
  const [open, setOpen] = useState(false);

  const handleSelect = useCallback(
    async (locale: SupportedLocale) => {
      setOpen(false);
      if (locale === language) return;
      try {
        await setI18nLanguage(locale);
        await setStoredLanguage(locale);
        setLang(locale);
        if (Platform.OS !== "web" && locale === "ar" && !I18nManager.isRTL) {
          I18nManager.forceRTL(true);
        } else if (Platform.OS !== "web" && locale !== "ar" && I18nManager.isRTL) {
          I18nManager.forceRTL(false);
        }
      } catch (_) {
        // Still update UI; storage may fail
      }
    },
    [language, setLang]
  );

  const currentLabel = LABELS[language as SupportedLocale] ?? "EN";
  const isRTL = I18nManager.isRTL;

  return (
    <View style={styles.wrap} collapsable={false}>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.triggerPressed]}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel={`Language: ${currentLabel}. Tap to change.`}
        accessibilityState={{ expanded: open }}
      >
        <Text style={styles.triggerText}>{currentLabel}</Text>
        <Text style={styles.triggerChevron}>▼</Text>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
        statusBarTranslucent
      >
        <Pressable
          style={[styles.modalBackdrop, isRTL && styles.modalBackdropRTL]}
          onPress={() => setOpen(false)}
          accessibilityLabel="Close language menu"
        >
          <View style={styles.dropdown} onStartShouldSetResponder={() => true}>
            {SUPPORTED_LANGUAGES.map((loc) => (
              <Pressable
                key={loc}
                onPress={() => handleSelect(loc)}
                style={({ pressed }) => [
                  styles.option,
                  loc === language && styles.optionActive,
                  pressed && styles.optionPressed,
                ]}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: loc === language }}
              >
                <Text
                  style={[
                    styles.optionText,
                    loc === language && styles.optionTextActive,
                  ]}
                >
                  {LABELS[loc]}
                </Text>
              </Pressable>
            ))}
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
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#f1f5f9",
    borderRadius: 8,
    minWidth: 56,
    minHeight: 44,
    justifyContent: "center",
    gap: 4,
  },
  triggerPressed: {
    backgroundColor: "#e2e8f0",
  },
  triggerText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1e40af",
  },
  triggerChevron: {
    fontSize: 10,
    color: "#1e40af",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.3)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
    paddingTop: 56,
    paddingRight: Platform.OS === "web" ? 200 : 16,
  },
  modalBackdropRTL: {
    alignItems: "flex-start",
    paddingRight: 0,
    paddingLeft: Platform.OS === "web" ? 200 : 16,
  },
  dropdown: {
    backgroundColor: "#fff",
    borderRadius: 8,
    minWidth: 120,
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 4px 12px rgba(0,0,0,0.15)", zIndex: 10001 }
      : { elevation: 8, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 8 }),
  },
  option: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    minHeight: 48,
    justifyContent: "center",
  },
  optionActive: {
    backgroundColor: "#eff6ff",
  },
  optionPressed: {
    backgroundColor: "#dbeafe",
  },
  optionText: {
    fontSize: 15,
    color: "#334155",
  },
  optionTextActive: {
    color: "#1e40af",
    fontWeight: "600",
  },
});
