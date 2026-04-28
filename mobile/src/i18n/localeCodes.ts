/**
 * Supported locale list + normalization (no i18next instance). Shared by `index.ts` and `autoLanguageDetector`.
 */
/** Primary locale string in AsyncStorage (legacy + sync mirror). */
export const LANG_STORAGE_KEY = "stayline_language";
/** JSON `{ locale, source, ts }` for manual vs auto-detected preference. */
export const LANG_PREFS_KEY = "stayline_language_prefs";
/** Locales removed from the app; reads map to `en`. */
export const LEGACY_REMOVED_LOCALES = new Set(["ar", "ur"]);

export const SUPPORTED_LANGUAGES = [
  "en",
  "de",
  "fr",
  "es",
  "ko",
  "ja",
  "zh-Hans",
  "da",
  "el",
  "tr",
  "it",
  "ru",
] as const;

export type SupportedLocale = (typeof SUPPORTED_LANGUAGES)[number];

export const SUPPORTED_SET = new Set<string>(SUPPORTED_LANGUAGES);

/** Stored value may use legacy tags (e.g. zh-cn) before we standardized on zh-Hans. */
export const STORED_LOCALE_ALIASES: Record<string, SupportedLocale> = {
  "zh-cn": "zh-Hans",
  "zh-hans": "zh-Hans",
  "zh-sg": "zh-Hans",
};

export function normalizeAppLocale(lng: string | undefined | null): SupportedLocale {
  if (!lng) return "en";
  const raw = lng.replace(/_/g, "-").trim();
  const lower = raw.toLowerCase();
  if (LEGACY_REMOVED_LOCALES.has(lower) || LEGACY_REMOVED_LOCALES.has(raw)) return "en";
  if (lower === "zh-cn" || lower === "zh-hans" || lower === "zh-sg") return "zh-Hans";
  if (SUPPORTED_SET.has(raw)) return raw as SupportedLocale;
  const base = lower.split("-")[0] ?? "en";
  if (LEGACY_REMOVED_LOCALES.has(base)) return "en";
  if (SUPPORTED_SET.has(base)) return base as SupportedLocale;
  return "en";
}
