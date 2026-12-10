// src/game/sentences.ts — loads the bundled sentence banks and picks a
// sentence for each round: short sentences early, longer later, N4 mixed
// in once the difficulty allows, no repeats within a run.

import { BALANCE, type DifficultyKey } from '@/game/balance';
import type { Level, Sentence, SentenceFile } from '@/game/types';
import type { Rand } from '@/game/rng';

// Metro bundles these JSON files into the app; `require` + cast keeps tsc
// from inferring a 20,000-object literal type (which would make
// type-checking painfully slow). Runtime is a plain parsed object either way.
const n5File = require('../assets/data/sentences.n5.json') as SentenceFile;
const n4File = require('../assets/data/sentences.n4.json') as SentenceFile;

interface Bank {
  level: Level;
  /** word-block count -> sentences with exactly that many blocks. */
  byWordCount: Map<number, Sentence[]>;
}

function buildBank(file: SentenceFile, level: Level): Bank {
  const byWordCount = new Map<number, Sentence[]>();
  for (const s of file.sentences) {
    const n = s.blocks.length;
    if (n < 3 || n > BALANCE.maxWordBlocks) continue; // engine serves 3..8
    let bucket = byWordCount.get(n);
    if (!bucket) byWordCount.set(n, (bucket = []));
    bucket.push(s);
  }
  return { level, byWordCount };
}

// Built lazily on first pick — the JSON itself is bundled, but bucket
// construction only happens when a game actually starts.
let n5Bank: Bank | null = null;
let n4Bank: Bank | null = null;

function banks(): [Bank, Bank] {
  if (!n5Bank) n5Bank = buildBank(n5File, 'N5');
  if (!n4Bank) n4Bank = buildBank(n4File, 'N4');
  return [n5Bank, n4Bank];
}

/** Preferred word-count window per round — the difficulty ramp.
 *  Round 1 eases in with 3-4 word sentences; by round 10 you're building
 *  7-8 word monsters. */
export function wordWindow(round: number): [number, number] {
  if (round <= 2) return [3, 4];
  if (round <= 4) return [4, 5];
  if (round <= 6) return [5, 6];
  if (round <= 9) return [6, 7];
  return [7, BALANCE.maxWordBlocks];
}

export interface PickOptions {
  round: number; // 1-based
  difficulty: DifficultyKey;
  rand: Rand; // the run's seeded RNG — picks are reproducible
  excludeIds: Set<number>; // sentence ids already used this run
}

/** Pick a sentence for this round. Deterministic given the RNG stream. */
export function pickSentence({
  round,
  difficulty,
  rand,
  excludeIds,
}: PickOptions): { sentence: Sentence; level: Level } {
  const d = BALANCE.difficulties[difficulty];
  const [n5, n4] = banks();

  // N4 mixes in once the difficulty allows it — 25% of rounds.
  const preferred = round >= d.n4FromRound && rand() < 0.25 ? n4 : n5;

  const tryBucket = (bank: Bank, n: number): Sentence | null => {
    const bucket = bank.byWordCount.get(n);
    if (!bucket || bucket.length === 0) return null;
    // 8 attempts to find an unused sentence; heavy players may eventually
    // see a repeat, which is fine (spaced repetition, honestly).
    for (let i = 0; i < 8; i++) {
      const s = bucket[Math.floor(rand() * bucket.length)];
      if (!excludeIds.has(s.id)) return s;
    }
    return bucket[Math.floor(rand() * bucket.length)];
  };

  const range = (lo: number, hi: number): number[] => {
    const out: number[] = [];
    for (let n = lo; n <= hi; n++) out.push(n);
    return out;
  };
  const [lo, hi] = wordWindow(round);

  // Preferred window first (short->long), then widen: +1..8, then 3..lo-1.
  // Cross-fallback to the other bank so a dry bucket never stalls the game.
  const sizes = [
    ...range(lo, hi),
    ...range(hi + 1, BALANCE.maxWordBlocks),
    ...range(3, lo - 1),
  ];
  for (const n of sizes) {
    for (const bank of [preferred, preferred === n5 ? n4 : n5]) {
      const s = tryBucket(bank, n);
      if (s) return { sentence: s, level: bank.level };
    }
  }

  // Unreachable in practice (N5 buckets hold thousands each) — but never
  // crash a run because of data.
  const anyBucket = [...n5.byWordCount.values()][0];
  return { sentence: anyBucket[0], level: 'N5' };
}

/** Total sentences available per bank (post word-count filter) — debug aid. */
export function bankStats(): { n5: number; n4: number } {
  const [n5, n4] = banks();
  const total = (b: Bank) => [...b.byWordCount.values()].reduce((a, v) => a + v.length, 0);
  return { n5: total(n5), n4: total(n4) };
}

/* ---- whole-bank access (Collection + Recall) --------------------------
 * The picker above serves one sentence per round; the Collection menu
 * and the Recall pool need the WHOLE bank, and the sentence detail view
 * needs id lookup. The shipped assets contain only 3..8-block sentences
 * (bank-ship.js guarantees it), so these lists are exactly the bank. */

export interface BankView {
  n5: Sentence[];
  n4: Sentence[];
}

let bankView: BankView | null = null;

/** Every shipped sentence, in bank order (sorted by id at build time). */
export function allSentences(): BankView {
  if (!bankView) bankView = { n5: n5File.sentences, n4: n4File.sentences };
  return bankView;
}

let idIndex: Map<number, { sentence: Sentence; level: Level }> | null = null;

/** Look a sentence up by Tatoeba id (detail view, tutorial picks). */
export function findSentence(id: number): { sentence: Sentence; level: Level } | null {
  if (!idIndex) {
    idIndex = new Map();
    const view = allSentences();
    for (const s of view.n5) idIndex.set(s.id, { sentence: s, level: 'N5' });
    for (const s of view.n4) idIndex.set(s.id, { sentence: s, level: 'N4' });
  }
  return idIndex.get(id) ?? null;
}
