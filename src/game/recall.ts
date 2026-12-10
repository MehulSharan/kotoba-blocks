// src/game/recall.ts — pure logic for the Recall quiz mode. The pool is
// every sentence the player has DISCOVERED (solved) in the game; each
// question shows the English translation and asks which of three block
// orders rebuilds the Japanese. Pure functions + the run RNG — the same
// deterministic-and-unit-testable contract as engine.ts.

import { shuffle, type Rand } from '@/game/rng';
import type { Block, Sentence } from '@/game/types';

export interface RecallQuestion {
  sentence: Sentence;
  /** The options in display order; options[correct] is the answer. */
  options: Block[][];
  correct: number;
}

/** Player-visible identity of an arrangement: the surface sequence (what
 *  the chips show). Two options that differ only in readings behind the
 *  same surfaces would look identical — that's an ambiguous quiz, so
 *  distinctness is judged by what the player can see. */
const key = (bs: readonly Block[]): string => bs.map((b) => b.s).join('\u0000');

/** A subtle wrong order: swap one or two ADJACENT pairs. Reads almost
 *  right at a glance — the distractor that makes the quiz a memory test
 *  instead of a "which looks shuffled least" test. */
function subtlePerm(blocks: readonly Block[], rand: Rand): Block[] {
  const out = [...blocks];
  const swaps = 1 + Math.floor(rand() * 2); // 1 or 2 adjacent swaps
  for (let s = 0; s < swaps; s++) {
    const i = Math.floor(rand() * (out.length - 1));
    const tmp = out[i];
    out[i] = out[i + 1];
    out[i + 1] = tmp;
  }
  return out;
}

/** Build one question: the correct order + two distinct wrong orders.
 *  Deterministic given the RNG stream. Never returns two equal-looking
 *  options (guarded by surface-key); degenerate data (a sentence whose
 *  every arrangement collides — impossible for rebuildable 3+ block
 *  sentences, but never crash a run) falls back to the reverse order. */
export function buildQuestion(sentence: Sentence, rand: Rand): RecallQuestion {
  const seen = new Set<string>([key(sentence.blocks)]);
  const wrongs: Block[][] = [];

  const tryPush = (cand: Block[]): boolean => {
    const k = key(cand);
    if (seen.has(k)) return false;
    seen.add(k);
    wrongs.push(cand);
    return true;
  };

  tryPush(subtlePerm(sentence.blocks, rand));
  for (let attempt = 0; wrongs.length < 2 && attempt < 24; attempt++) {
    tryPush(shuffle(sentence.blocks, rand));
  }
  while (wrongs.length < 2) wrongs.push([...sentence.blocks].reverse());

  const options = shuffle([sentence.blocks, ...wrongs], rand);
  const correct = options.findIndex((o) => o === sentence.blocks);
  return { sentence, options, correct };
}

/** Assemble a whole run: shuffle the pool, take up to `count`, build a
 *  question per sentence. A pool smaller than `count` runs shorter —
 *  the caller enforces the pool floor (RECALL.minPool). */
export function buildRecallRun(
  pool: readonly Sentence[],
  rand: Rand,
  count: number,
): RecallQuestion[] {
  const picked = shuffle([...pool], rand).slice(0, count);
  return picked.map((s) => buildQuestion(s, rand));
}
