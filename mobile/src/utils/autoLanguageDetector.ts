/**
 * Resolves the app locale on cold start: manual choice always wins; otherwise browser / device
 * language with 7-day cache for auto-detected values. No IP geolocation (privacy + no external API).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Localization from "expo-localization";
import { Platform } from "react-native";

import {
  LANG_PREFS_KEY,
  LANG_STORAGE_KEY,
  LEGACY_REMOVED_LOCALES,
  normalizeAppLocale,
  SUPPORTED_SET,
  STORED_LOCALE_ALIASES,
  type SupportedLocale,
} from "@/i18n/localeCodes";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

type LanguagePreferenceSource = "manual" | "auto";

type LanguagePreferenceRecord = {
  locale: SupportedLocale;
  source: LanguagePreferenceSource;
  ts: number;
};

/** Ordered: first matching navigator tag wins (user's primary browser language first). */
const NAVIGATOR_PREFIX_RULES: [RegExp, SupportedLocale][] = [
  [/^de(?:-|$)/i, "de"],
  [/^fr(?:-|$)/i, "fr"],
  [/^es(?:-|$)/i, "es"],
  [/^ko(?:-|$)/i, "ko"],
  [/^ja(?:-|$)/i, "ja"],
  /** Option A + country mapping: all common `zh-*` UI tags map to bundled `zh-Hans`. */
  [/^zh(?:-|$)/i, "zh-Hans"],
  [/^da(?:-|$)/i, "da"],
  [/^el(?:-|$)/i, "el"],
  [/^tr(?:-|$)/i, "tr"],
  [/^it(?:-|$)/i, "it"],
  [/^ru(?:-|$)/i, "ru"],
];

function parsePrefs(raw: string | null): LanguagePreferenceRecord | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<LanguagePreferenceRecord>;
    if (!o || typeof o.locale !== "string" || !SUPPORTED_SET.has(o.locale)) return null;
    if (o.source !== "manual" && o.source !== "auto") return null;
    if (typeof o.ts !== "number" || !Number.isFinite(o.ts)) return null;
    return { locale: o.locale as SupportedLocale, source: o.source, ts: o.ts };
  } catch {
    return null;
  }
}

async function writePrefs(record: LanguagePreferenceRecord): Promise<void> {
  await AsyncStorage.setItem(LANG_STORAGE_KEY, record.locale);
  await AsyncStorage.setItem(LANG_PREFS_KEY, JSON.stringify(record));
}

function navigatorLanguageTags(): string[] {
  if (Platform.OS !== "web" || typeof navigator === "undefined") return [];
  const n = navigator as Navigator & { languages?: readonly string[] };
  if (Array.isArray(n.languages) && n.languages.length > 0) {
    return [...n.languages];
  }
  if (n.language) return [n.language];
  return [];
}

function localeFromNavigatorList(): SupportedLocale {
  const list = navigatorLanguageTags();
  for (const tag of list) {
    const t = tag.trim();
    if (!t) continue;
    for (const [re, loc] of NAVIGATOR_PREFIX_RULES) {
      if (re.test(t)) return loc;
    }
    const normalized = normalizeAppLocale(t);
    if (normalized !== "en") return normalized;
  }
  return "en";
}

function localeFromDevice(): SupportedLocale {
  try {
    const locales = Localization.getLocales();
    const tag = locales?.[0]?.languageTag ?? locales?.[0]?.languageCode ?? "en";
    return normalizeAppLocale(tag);
  } catch {
    return "en";
  }
}

function inferLocaleFromEnvironment(): SupportedLocale {
  if (Platform.OS === "web") {
    const fromNav = localeFromNavigatorList();
    return fromNav;
  }
  return localeFromDevice();
}

async function readLegacyPlainLocale(): Promise<SupportedLocale | null> {
  try {
    const stored = await AsyncStorage.getItem(LANG_STORAGE_KEY);
    if (!stored) return null;
    const lower = stored.replace(/_/g, "-").toLowerCase();
    if (LEGACY_REMOVED_LOCALES.has(lower)) {
      await AsyncStorage.setItem(LANG_STORAGE_KEY, "en");
      return "en";
    }
    if (SUPPORTED_SET.has(stored)) return stored as SupportedLocale;
    const alias = STORED_LOCALE_ALIASES[lower];
    if (alias) return alias;
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Read-only: manual locale, cached auto (under seven days), or legacy plain `stayline_language` when no prefs JSON exists.
 * Returns `null` when only stale auto prefs exist (caller should re-run `detectLanguage()`).
 */
export async function peekEffectiveStoredLanguage(): Promise<SupportedLocale | null> {
  try {
    const prefsRaw = await AsyncStorage.getItem(LANG_PREFS_KEY);
    const prefs = parsePrefs(prefsRaw);
    if (prefs?.source === "manual") return prefs.locale;
    if (prefs?.source === "auto" && Date.now() - prefs.ts < SEVEN_DAYS_MS) return prefs.locale;
    const hadValidPrefs = prefs != null;
    if (!hadValidPrefs) return await readLegacyPlainLocale();
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves initial UI language.
 * - Manual choice: never overridden.
 * - Auto: refreshed after 7 days (re-read browser / device languages).
 * - Legacy installs (plain `stayline_language` only): treated as manual migration.
 */
export async function detectLanguage(): Promise<SupportedLocale> {
  try {
    const prefsRaw = await AsyncStorage.getItem(LANG_PREFS_KEY);
    const prefs = parsePrefs(prefsRaw);

    if (prefs?.source === "manual") {
      await AsyncStorage.setItem(LANG_STORAGE_KEY, prefs.locale);
      return prefs.locale;
    }

    if (prefs?.source === "auto" && Date.now() - prefs.ts < SEVEN_DAYS_MS) {
      await AsyncStorage.setItem(LANG_STORAGE_KEY, prefs.locale);
      return prefs.locale;
    }

    /** Stale auto: `stayline_language` still mirrors old locale — do not treat as legacy manual. */
    const hadValidPrefs = prefs != null;
    if (!hadValidPrefs) {
      const legacy = await readLegacyPlainLocale();
      if (legacy !== null) {
        await writePrefs({ locale: legacy, source: "manual", ts: Date.now() });
        return legacy;
      }
    }

    const detected = inferLocaleFromEnvironment();
    const safe = normalizeAppLocale(detected);
    await writePrefs({ locale: safe, source: "auto", ts: Date.now() });
    return safe;
  } catch {
    return "en";
  }
}
