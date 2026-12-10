// src/store/discoveryStore.ts — the sentence collection ledger. Every
// sentence the player SOLVES (in the game or the tutorial) gets its id
// recorded here, chronologically; the Collection menu renders the whole
// bank against this ledger (revealed vs silhouette) and the Recall mode
// draws its question pool from it. Persisted separately from kb-meta so
// the collection survives a "reset stats" but dies with "reset progress"
// (settings wires both — the collection IS progress).

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface DiscoveryState {
  /** Discovered sentence ids, oldest first (Tatoeba ids — unique across
   *  banks, enforced by bank-qc's cross-bank duplicate gate). */
  discovered: number[];
  /** Record a solved sentence. Idempotent — re-solving a sentence you
   *  already have keeps its original discovery order (the collection's
   *  "newest first" section stays stable). */
  discover: (id: number) => void;
  reset: () => void;
}

export const useDiscoveryStore = create<DiscoveryState>()(
  persist(
    (set) => ({
      discovered: [],
      discover: (id) =>
        set((s) => (s.discovered.includes(id) ? s : { discovered: [...s.discovered, id] })),
      reset: () => set({ discovered: [] }),
    }),
    {
      name: 'kb-discovery',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

/** The recall pool + collection "revealed" set as one lookup — building a
 *  Set per render from the array is O(n) but n = discoveries (starts at 0),
 *  never the 35k bank. */
export const discoveredSet = (ids: readonly number[]): Set<number> => new Set(ids);
