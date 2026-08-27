/**
 * i18n: English + 11 additional locales (LTR). Legacy `ar` / `ur` are migrated to English on read.
 * New locale JSON files may include a root `_meta` field (stripped before load) for tooling/disclaimers.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Localization from "expo-localization";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import { detectLanguage, peekEffectiveStoredLanguage } from "@/utils/autoLanguageDetector";

import daRaw from "./locales/da/translation.json";
import deRaw from "./locales/de/translation.json";
import elRaw from "./locales/el/translation.json";
import enRaw from "./locales/en/translation.json";
import { enPolicyBundle } from "./policyEnBundle";
import { POLICY_LOCALE_OVERLAYS } from "./policyOverlays/registry";
import esRaw from "./locales/es/translation.json";
import frRaw from "./locales/fr/translation.json";
import itRaw from "./locales/it/translation.json";
import jaRaw from "./locales/ja/translation.json";
import koRaw from "./locales/ko/translation.json";
import ruRaw from "./locales/ru/translation.json";
import trRaw from "./locales/tr/translation.json";
import zhHansRaw from "./locales/zh-Hans/translation.json";

import {
  LANG_PREFS_KEY,
  LANG_STORAGE_KEY,
  normalizeAppLocale,
  SUPPORTED_LANGUAGES,
  type SupportedLocale,
} from "./localeCodes";

export {
  LANG_PREFS_KEY,
  LANG_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  normalizeAppLocale,
  type SupportedLocale,
} from "./localeCodes";

/** Locales that use RTL layout (I18nManager + writing direction). */
const RTL_LOCALES: SupportedLocale[] = [];

function stripMeta<T extends Record<string, unknown>>(raw: T): Omit<T, "_meta"> {
  const { _meta, ...rest } = raw as T & { _meta?: unknown };
  void _meta;
  return rest as Omit<T, "_meta">;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Deep-merge policy trees: English master + locale overrides (per-key). */
function deepMergeRecords(base: Record<string, unknown>, overlay: Record<string, unknown>): Record<string, unknown> {
  const keys = new Set([...Object.keys(base), ...Object.keys(overlay)]);
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const b = base[key];
    const o = overlay[key];
    if (o === undefined) {
      if (b !== undefined) out[key] = isPlainObject(b) ? deepMergeRecords(b, {}) : b;
      continue;
    }
    if (b === undefined) {
      out[key] = isPlainObject(o) ? deepMergeRecords({}, o) : o;
      continue;
    }
    if (isPlainObject(b) && isPlainObject(o)) {
      out[key] = deepMergeRecords(b, o);
    } else {
      out[key] = o;
    }
  }
  return out;
}

/** Ensures every locale has full `policies.*` keys from `policyEnBundle`, with optional locale JSON / overlay overrides. */
function withMergedPoliciesBundle(translation: Record<string, unknown>): Record<string, unknown> {
  const enPolicies = (enPolicyBundle as { policies: Record<string, unknown> }).policies;
  const localePolicies = (translation.policies as Record<string, unknown>) ?? {};
  return {
    ...translation,
    policies: deepMergeRecords(enPolicies, localePolicies),
  };
}

/** English master + optional per-locale translated overlay (`policyOverlays/*`). */
function mergeTranslationWithPolicyOverlay(raw: Record<string, unknown>, localeKey: string): Record<string, unknown> {
  const strip = stripMeta(raw);
  const overlay = POLICY_LOCALE_OVERLAYS[localeKey];
  if (!overlay) {
    return withMergedPoliciesBundle(strip);
  }
  return withMergedPoliciesBundle({
    ...strip,
    policies: deepMergeRecords((strip.policies as Record<string, unknown>) ?? {}, overlay),
  });
}

const de = mergeTranslationWithPolicyOverlay(deRaw as Record<string, unknown>, "de");
const fr = mergeTranslationWithPolicyOverlay(frRaw as Record<string, unknown>, "fr");
const es = mergeTranslationWithPolicyOverlay(esRaw as Record<string, unknown>, "es");
const ko = mergeTranslationWithPolicyOverlay(koRaw as Record<string, unknown>, "ko");
const ja = mergeTranslationWithPolicyOverlay(jaRaw as Record<string, unknown>, "ja");
const zhHans = mergeTranslationWithPolicyOverlay(zhHansRaw as Record<string, unknown>, "zh-Hans");
const da = mergeTranslationWithPolicyOverlay(daRaw as Record<string, unknown>, "da");
const el = mergeTranslationWithPolicyOverlay(elRaw as Record<string, unknown>, "el");
const tr = mergeTranslationWithPolicyOverlay(trRaw as Record<string, unknown>, "tr");
const it = mergeTranslationWithPolicyOverlay(itRaw as Record<string, unknown>, "it");
const ru = mergeTranslationWithPolicyOverlay(ruRaw as Record<string, unknown>, "ru");

/** Legal/policy copy is maintained in `policyEnBundle.ts` (EN master); other locales fall back until translated. */
const enTranslation = {
  ...stripMeta(enRaw as Record<string, unknown>),
  ...enPolicyBundle,
} as Record<string, unknown>;

export function isRTL(locale: string): boolean {
  const n = normalizeAppLocale(locale);
  return RTL_LOCALES.includes(n);
}

const resources = {
  en: { translation: enTranslation },
  de: { translation: de },
  fr: { translation: fr },
  es: { translation: es },
  ko: { translation: ko },
  ja: { translation: ja },
  "zh-Hans": { translation: zhHans },
  da: { translation: da },
  el: { translation: el },
  tr: { translation: tr },
  it: { translation: it },
  ru: { translation: ru },
};

function getDeviceLocale(): SupportedLocale {
  try {
    const locales = Localization.getLocales();
    const tag = locales?.[0]?.languageTag ?? locales?.[0]?.languageCode ?? "en";
    return normalizeAppLocale(tag);
  } catch {
    return "en";
  }
}

export async function getStoredLanguage(): Promise<SupportedLocale | null> {
  return peekEffectiveStoredLanguage();
}

export type LanguagePreferenceSource = "manual" | "auto";

export async function setStoredLanguage(
  locale: SupportedLocale,
  source: LanguagePreferenceSource = "manual"
): Promise<void> {
  try {
    await AsyncStorage.setItem(LANG_STORAGE_KEY, locale);
    await AsyncStorage.setItem(
      LANG_PREFS_KEY,
      JSON.stringify({ locale, source, ts: Date.now() } satisfies {
        locale: SupportedLocale;
        source: LanguagePreferenceSource;
        ts: number;
      })
    );
  } catch {
    try {
      await AsyncStorage.setItem(LANG_STORAGE_KEY, locale);
    } catch {
      /* ignore */
    }
  }
}

export async function initI18n(): Promise<SupportedLocale> {
  let locale: SupportedLocale;
  try {
    locale = await detectLanguage();
  } catch {
    locale = getDeviceLocale();
  }

  if (i18n.isInitialized) {
    const current = normalizeAppLocale(i18n.language);
    if (current !== locale) {
      await i18n.changeLanguage(locale);
    }
    return normalizeAppLocale(i18n.language);
  }

  await i18n.use(initReactI18next).init({
    resources,
    lng: locale,
    fallbackLng: "en",
    supportedLngs: [...SUPPORTED_LANGUAGES],
    /**
     * Must be false when a locale uses a region/script segment we keep in the bundle key
     * (e.g. `zh-Hans`). If true, i18next's `isSupportedCode` only checks the base language
     * (`zh`), which is not in `supportedLngs`, so Chinese is rejected and everything falls back to `en`.
     */
    nonExplicitSupportedLngs: false,
    lowerCaseLng: false,
    compatibilityJSON: "v4",
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
      /** Ensures web + native trees re-render when `changeLanguage` runs (Expo Router / strict mode safe). */
      bindI18n: "languageChanged loaded",
      bindI18nStore: "added removed",
    },
  });

  return locale;
}

export function changeLanguage(locale: SupportedLocale): Promise<void> {
  return i18n.changeLanguage(locale).then(() => undefined);
}

export default i18n;
