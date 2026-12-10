// src/store/metaStore.ts — long-term progress (persisted).
// Streak logic lands now so the game engine (Phase 2) can simply call recordGame().

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DifficultyKey } from '@/game/balance';

type BestScores = Record<DifficultyKey, number>;

interface MetaState {
  bestScore: BestScores;
  bestRecall: number; // best Recall-quiz score (its own ladder — modes don't compete)
  gamesPlayed: number;
  totalRounds: number;
  streakCount: number;
  lastPlayedDay: string | null; // 'YYYY-MM-DD' in local time
  recordGame: (difficulty: DifficultyKey, score: number, rounds: number) => void;
  recordRecall: (score: number, rounds: number) => void;
  reset: () => void;
}

const dayKey = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/** Streak + totals bookkeeping shared by every run recorder — a run is a
 *  run: the streak clock and the lifetime counters treat game runs and
 *  recall runs identically. */
function withRunBookkeeping(
  s: MetaState,
  rounds: number,
): Pick<MetaState, 'gamesPlayed' | 'totalRounds' | 'streakCount' | 'lastPlayedDay'> {
  const today = dayKey(new Date());
  let streakCount = s.streakCount;
  if (s.lastPlayedDay !== today) {
    const yesterday = dayKey(new Date(Date.now() - 86_400_000));
    streakCount = s.lastPlayedDay === yesterday ? s.streakCount + 1 : 1;
  }
  return {
    gamesPlayed: s.gamesPlayed + 1,
    totalRounds: s.totalRounds + rounds,
    streakCount,
    lastPlayedDay: today,
  };
}

const initial = {
  bestScore: { easy: 0, normal: 0, hard: 0 } as BestScores,
  bestRecall: 0,
  gamesPlayed: 0,
  totalRounds: 0,
  streakCount: 0,
  lastPlayedDay: null as string | null,
};

export const useMetaStore = create<MetaState>()(
  persist(
    (set) => ({
      ...initial,
      recordGame: (difficulty, score, rounds) =>
        set((s) => ({
          bestScore: {
            ...s.bestScore,
            [difficulty]: Math.max(s.bestScore[difficulty] ?? 0, score),
          },
          ...withRunBookkeeping(s, rounds),
        })),
      recordRecall: (score, rounds) =>
        set((s) => ({
          bestRecall: Math.max(s.bestRecall ?? 0, score),
          ...withRunBookkeeping(s, rounds),
        })),
      reset: () => set({ ...initial }),
    }),
    {
      name: 'kb-meta',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
