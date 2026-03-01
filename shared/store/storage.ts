/**
 * Platform-agnostic storage adapter for persist (e.g. AsyncStorage, SecureStore).
 * App provides implementation when creating stores.
 */
export interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
