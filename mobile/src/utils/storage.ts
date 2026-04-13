/**
 * Storage helpers: AsyncStorage wrapper, SecureStore on native / localStorage on web, language preference.
 */
import { Platform } from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

import { LANG_STORAGE_KEY } from "@/i18n";
import type { SupportedLocale } from "@/i18n";

const PREFIX = "stayline_";

export const storage = {
  async getItem<T = string>(key: string): Promise<T | null> {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    if (raw == null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return raw as T;
    }
  },
  async setItem(key: string, value: unknown): Promise<void> {
    await AsyncStorage.setItem(
      PREFIX + key,
      typeof value === "string" ? value : JSON.stringify(value)
    );
  },
  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(PREFIX + key);
  },
};

function getSecureStorage() {
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    return {
      async getItem(key: string): Promise<string | null> {
        return localStorage.getItem(PREFIX + key);
      },
      async setItem(key: string, value: string): Promise<void> {
        localStorage.setItem(PREFIX + key, value);
      },
      async removeItem(key: string): Promise<void> {
        localStorage.removeItem(PREFIX + key);
      },
    };
  }
  return {
    async getItem(key: string) {
      return SecureStore.getItemAsync(PREFIX + key);
    },
    async setItem(key: string, value: string) {
      return SecureStore.setItemAsync(PREFIX + key, value);
    },
    async removeItem(key: string) {
      return SecureStore.deleteItemAsync(PREFIX + key);
    },
  };
}

export const secureStorage = getSecureStorage();

export async function getStoredLanguage(): Promise<SupportedLocale | null> {
  const raw = await AsyncStorage.getItem(LANG_STORAGE_KEY);
  if (raw === "en" || raw === "ar" || raw === "ur") return raw;
  return null;
}

export async function setStoredLanguage(locale: SupportedLocale): Promise<void> {
  await AsyncStorage.setItem(LANG_STORAGE_KEY, locale);
}
