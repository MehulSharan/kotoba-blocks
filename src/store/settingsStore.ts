// src/store/settingsStore.ts — user preferences (persisted).

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface SettingsState {
  sound: boolean;
  haptics: boolean;
  romajiSubtext: boolean; // show romaji under JP blocks (game screen uses this)
  hasOnboarded: boolean;
  toggleSound: () => void;
  toggleHaptics: () => void;
  toggleRomaji: () => void;
  setHasOnboarded: (v: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      sound: true,
      haptics: true,
      romajiSubtext: true,
      hasOnboarded: false,
      toggleSound: () => set((s) => ({ sound: !s.sound })),
      toggleHaptics: () => set((s) => ({ haptics: !s.haptics })),
      toggleRomaji: () => set((s) => ({ romajiSubtext: !s.romajiSubtext })),
      setHasOnboarded: (v) => set({ hasOnboarded: v }),
    }),
    {
      name: 'kb-settings',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
