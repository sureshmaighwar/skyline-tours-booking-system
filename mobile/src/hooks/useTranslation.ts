/**
 * useTranslation: wrapper around react-i18next with RTL and language change support.
 * Normalizes language codes (including zh-Hans) for comparisons and storage.
 */
import { useCallback, useMemo } from "react";

import { useTranslation as useI18nTranslation } from "react-i18next";

import { isRTL, normalizeAppLocale, SUPPORTED_LANGUAGES, type SupportedLocale } from "@/i18n";

const SUPPORTED_SET = new Set<string>(SUPPORTED_LANGUAGES);

function normalizeLocale(lng: string | undefined): SupportedLocale {
  return normalizeAppLocale(lng ?? "en");
}

export function useTranslation(ns?: string) {
  const { t, i18n, ready } = useI18nTranslation(ns);
  const language = useMemo(() => normalizeLocale(i18n.language), [i18n.language]);
  const rtl = isRTL(language);

  const changeLanguage = useCallback(
    (lng: SupportedLocale) => {
      if (!SUPPORTED_SET.has(lng)) return Promise.resolve();
      return i18n.changeLanguage(lng);
    },
    [i18n]
  );

  return {
    t,
    i18n,
    ready,
    loading: !ready,
    language,
    changeLanguage,
    isRTL: rtl,
  };
}
