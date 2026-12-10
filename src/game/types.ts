// src/game/types.ts — the shape of the game data produced by the Phase 1
// pipeline (scripts/data/pipeline/build_dataset.py). One source of truth
// shared by the loader, the engine, and the SRS notes store.

/** One word block.
 *  s  = surface exactly as it appears in the sentence (kana/kanji)
 *  r  = reading (kana)
 *  ro = romaji (Hepburn, ASCII — safe for every font)
 *  m  = meaning gloss from the JLPT vocab list */
export interface Block {
  s: string;
  r: string;
  ro: string;
  m: string;
}

/** A single sentence record from sentences.n5.json / sentences.n4.json. */
export interface Sentence {
  id: number; // Tatoeba sentence id
  text: string; // full sentence incl. trailing punctuation
  t: string; // English translation
  audio: boolean; // Tatoeba audio exists (unused until a later phase)
  blocks: Block[]; // word blocks in correct order (punctuation stripped)
}

export type Level = 'N5' | 'N4';

/** Top-level shape of a sentences.*.json asset. */
export interface SentenceFile {
  meta: { level: string; built: string; source: string; sentenceCount: number };
  sentences: Sentence[];
}
