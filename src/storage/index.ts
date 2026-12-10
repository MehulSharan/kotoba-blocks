// src/storage/index.ts — tiny storage facade.
// Phase 0 uses AsyncStorage (works in Expo Go, dev builds, and web).
// When we create the first dev build (Phase 5) we can swap the internals
// to MMKV for speed without touching any calling code.

import AsyncStorage from '@react-native-async-storage/async-storage';

export const storage = {
  get: (key: string): Promise<string | null> => AsyncStorage.getItem(key),

  set: (key: string, value: string): Promise<void> => AsyncStorage.setItem(key, value),

  remove: (key: string): Promise<void> => AsyncStorage.removeItem(key),

  async getJSON<T>(key: string, fallback: T): Promise<T> {
    try {
      const raw = await AsyncStorage.getItem(key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },

  setJSON: (key: string, value: unknown): Promise<void> =>
    AsyncStorage.setItem(key, JSON.stringify(value)),
};
