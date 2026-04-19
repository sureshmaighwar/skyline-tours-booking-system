/**
 * i18n configuration: English, Arabic (RTL), optional Urdu.
 * Primary translations for the product are English + Arabic.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Localization from "expo-localization";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import ar from "./locales/ar/translation.json";
import en from "./locales/en/translation.json";
import ur from "./locales/ur/translation.json";

export const LANG_STORAGE_KEY = "stayline_language";
export const SUPPORTED_LANGUAGES = ["en", "ar", "ur"] as const;
export type SupportedLocale = (typeof SUPPORTED_LANGUAGES)[number];

const RTL_LOCALES: SupportedLocale[] = ["ar"];

export function isRTL(locale: string): boolean {
  return RTL_LOCALES.includes(locale as SupportedLocale);
}

const resources = {
  en: { translation: en },
  ar: { translation: ar },
  ur: { translation: ur },
};

function getDeviceLocale(): SupportedLocale {
  try {
    const locales = Localization.getLocales();
    const code = (locales?.[0]?.languageCode ?? "en").split("-")[0].toLowerCase();
    if (SUPPORTED_LANGUAGES.includes(code as SupportedLocale)) return code as SupportedLocale;
  } catch {
    /* ignore: locale detection unavailable */
  }
  return "en";
}

export async function getStoredLanguage(): Promise<SupportedLocale | null> {
  try {
    const stored = await AsyncStorage.getItem(LANG_STORAGE_KEY);
    if (stored && SUPPORTED_LANGUAGES.includes(stored as SupportedLocale))
      return stored as SupportedLocale;
  } catch {
    /* ignore: storage read failed */
  }
  return null;
}

export async function setStoredLanguage(locale: SupportedLocale): Promise<void> {
  await AsyncStorage.setItem(LANG_STORAGE_KEY, locale);
}

export async function initI18n(): Promise<SupportedLocale> {
  const stored = await getStoredLanguage();
  const locale = stored ?? getDeviceLocale();

  await i18n.use(initReactI18next).init({
    resources,
    lng: locale,
    fallbackLng: "en",
    compatibilityJSON: "v4",
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });

  return locale;
}

/** Changes app language and returns a Promise that resolves when done (so UI can await and re-render). */
export function changeLanguage(locale: SupportedLocale): Promise<void> {
  return i18n.changeLanguage(locale).then(() => undefined);
}

export default i18n;
