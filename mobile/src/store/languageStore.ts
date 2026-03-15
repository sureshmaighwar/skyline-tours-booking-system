/**
 * Language preference store. Persists to AsyncStorage via i18n; syncs with i18next.
 */
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { isRTL } from "@/i18n";
import type { SupportedLocale } from "@/i18n";

const LANG_KEY = "stayline_language_store";

export interface LanguageState {
  currentLanguage: SupportedLocale;
  isRTL: boolean;
}

export interface LanguageActions {
  setLanguage: (locale: SupportedLocale) => void;
}

const getDefaultLocale = (): SupportedLocale => "en";

export const useLanguageStore = create<LanguageState & LanguageActions>()(
  persist(
    (set, get) => ({
      currentLanguage: getDefaultLocale(),
      isRTL: false,
      setLanguage: (currentLanguage) => {
        set({ currentLanguage, isRTL: isRTL(currentLanguage) });
      },
    }),
    {
      name: LANG_KEY,
      storage: createJSONStorage<LanguageState & LanguageActions>(() => ({
        getItem: async (k) => AsyncStorage.getItem(k),
        setItem: async (k, v) => AsyncStorage.setItem(k, JSON.stringify(v)),
        removeItem: async (k) => AsyncStorage.removeItem(k),
      })),
      partialize: (s) => ({ currentLanguage: s.currentLanguage, isRTL: s.isRTL }),
    }
  )
);
