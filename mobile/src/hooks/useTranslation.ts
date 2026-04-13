/**
 * useTranslation: wrapper around react-i18next with RTL and language change support.
 * Normalizes language to base locale (en, ar, ur) so dropdown comparison works.
 */
import { useCallback, useMemo } from "react";

import { useTranslation as useI18nTranslation } from "react-i18next";

import { isRTL } from "@/i18n";
import { SUPPORTED_LANGUAGES, type SupportedLocale } from "@/i18n";

function normalizeLocale(lng: string | undefined): SupportedLocale {
  const base = (lng ?? "en").split("-")[0].toLowerCase();
  if (SUPPORTED_LANGUAGES.includes(base as SupportedLocale)) return base as SupportedLocale;
  return "en";
}

export function useTranslation(ns?: string) {
  const { t, i18n, ready } = useI18nTranslation(ns);
  const language = useMemo(() => normalizeLocale(i18n.language), [i18n.language]);
  const rtl = isRTL(language);

  const changeLanguage = useCallback(
    (lng: SupportedLocale) => {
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
