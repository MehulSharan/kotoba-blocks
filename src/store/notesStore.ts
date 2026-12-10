// src/store/notesStore.ts — the SRS notebook. Wrong taps automatically
// save the word block (with its sentence) as a note; the Review screen
// drills them on a Leitner-box schedule (0, 1, 2, 4, 7, 15 days).

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Block, Level, Sentence } from '@/game/types';

/** Days until a box-N note comes due again. Box 5 = mastered. */
export const BOX_INTERVAL_DAYS = [0, 1, 2, 4, 7, 15] as const;
export const MASTERED_BOX = 5;

export interface Note {
  id: string; // `${level}:${s}:${r}` — meeting the same word again = same note
  s: string; // surface
  r: string; // reading (kana)
  ro: string; // romaji
  m: string; // meaning
  sentenceId: number;
  sentenceText: string;
  sentenceT: string;
  level: Level;
  box: number; // 0..5
  dueDay: string; // 'YYYY-MM-DD' local time
  addedDay: string;
  wrongCount: number;
  rightCount: number;
}

/** Local-time day key. (metaStore has a private twin; tiny duplication is
 *  cheaper than a shared util import chain for two call sites.) */
export const dayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;

const addDays = (day: string, n: number): string => {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(y, m - 1, d + n);
  return dayKey(dt);
};

/** A note is due when its due day is today or earlier. */
export const isDue = (n: Note, today: string): boolean => n.dueDay <= today;

/** Notes due today, oldest stumbles first. */
export const dueNotes = (notes: Note[], today: string): Note[] =>
  notes.filter((n) => isDue(n, today));

interface NotesState {
  notes: Note[]; // newest first
  /** Save (or re-stumble) a block from a sentence. Re-stumbles demote the
   *  box and make the note due again today. Returns the stored note. */
  addNote: (block: Block, sentence: Sentence, level: Level) => Note;
  /** Grade a note during review: gotIt advances the box, miss demotes it. */
  reviewNote: (id: string, gotIt: boolean) => void;
  removeNote: (id: string) => void;
  reset: () => void;
}

const noteId = (level: Level, s: string, r: string): string => `${level}:${s}:${r}`;

export const useNotesStore = create<NotesState>()(
  persist(
    (set, get) => ({
      notes: [],

      addNote: (block, sentence, level) => {
        const today = dayKey(new Date());
        const id = noteId(level, block.s, block.r);
        const existing = get().notes.find((n) => n.id === id);
        if (existing) {
          const updated: Note = {
            ...existing,
            // keep the freshest sentence as the example
            sentenceId: sentence.id,
            sentenceText: sentence.text,
            sentenceT: sentence.t,
            box: Math.max(0, existing.box - 1),
            dueDay: today,
            wrongCount: existing.wrongCount + 1,
          };
          set((s) => ({ notes: [updated, ...s.notes.filter((n) => n.id !== id)] }));
          return updated;
        }
        const fresh: Note = {
          id,
          s: block.s,
          r: block.r,
          ro: block.ro,
          m: block.m,
          sentenceId: sentence.id,
          sentenceText: sentence.text,
          sentenceT: sentence.t,
          level,
          box: 0,
          dueDay: today, // just missed it — due for review right away
          addedDay: today,
          wrongCount: 1,
          rightCount: 0,
        };
        set((s) => ({ notes: [fresh, ...s.notes] }));
        return fresh;
      },

      reviewNote: (id, gotIt) =>
        set((s) => ({
          notes: s.notes.map((n): Note => {
            if (n.id !== id) return n;
            const today = dayKey(new Date());
            if (gotIt) {
              const box = Math.min(MASTERED_BOX, n.box + 1);
              return {
                ...n,
                box,
                dueDay: addDays(today, BOX_INTERVAL_DAYS[box]),
                rightCount: n.rightCount + 1,
              };
            }
            const box = Math.max(0, n.box - 1);
            return {
              ...n,
              box,
              dueDay: addDays(today, BOX_INTERVAL_DAYS[box]),
              wrongCount: n.wrongCount + 1,
            };
          }),
        })),

      removeNote: (id) => set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })),

      reset: () => set({ notes: [] }),
    }),
    {
      name: 'kb-notes',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
