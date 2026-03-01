/**
 * Mobile auth store with Expo SecureStore persistence.
 * Re-exports shared createAuthStore with platform storage.
 */
import * as SecureStore from "expo-secure-store";
import { createAuthStore } from "@shared/store/authStore";
import type { StorageAdapter } from "@shared/store";

const adapter: StorageAdapter = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  removeItem: (key) => SecureStore.deleteItemAsync(key),
};

const { useAuthStore } = createAuthStore(adapter);
export { useAuthStore };
