/**
 * Mobile auth store: SecureStore on native, localStorage on web (expo-secure-store is not supported on web).
 */
import { Platform } from "react-native";

import * as SecureStore from "expo-secure-store";

import { createAuthStore } from "@/shared";
import type { StorageAdapter } from "@/shared";

const webAdapter: StorageAdapter = {
  getItem: (key) => Promise.resolve(typeof localStorage !== "undefined" ? localStorage.getItem(key) : null),
  setItem: (key, value) => {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
    return Promise.resolve();
  },
  removeItem: (key) => {
    if (typeof localStorage !== "undefined") localStorage.removeItem(key);
    return Promise.resolve();
  },
};

// Use web adapter when on web OR when running in a browser (defensive: avoid SecureStore on web)
function getStorageAdapter(): StorageAdapter {
  if (Platform.OS === "web" || (typeof window !== "undefined" && typeof document !== "undefined")) {
    return webAdapter;
  }
  return {
    getItem: (key) => SecureStore.getItemAsync(key),
    setItem: (key, value) => SecureStore.setItemAsync(key, value),
    removeItem: (key) => SecureStore.deleteItemAsync(key),
  };
}

const adapter: StorageAdapter = getStorageAdapter();

const useAuthStore = createAuthStore(adapter);
export { useAuthStore };
