// src/game/engine.ts — pure round logic: assemble a round (shuffle the
// blocks so the puzzle isn't trivial) and score it with the transparent
// chips × multipliers math from balance.ts. No React here — every function
// is deterministic and unit-testable given the RNG stream.

import {
  BALANCE,
  buildSeconds,
  runTierMult,
  speedBonusMult,
  studySeconds,
  type DifficultyKey,
} from '@/game/balance';
import { pickSentence } from '@/game/sentences';
import { shuffle, type Rand } from '@/game/rng';
import type { Block, Level, Sentence } from '@/game/types';

export interface RoundPlan {
  sentence: Sentence;
  level: Level;
  round: number; // 1-based
  studySecs: number;
  buildSecs: number;
  /** The sentence's blocks, shuffled for the build tray. */
  tray: Block[];
}

/** Shuffle, but never hand back a near-original order (that would make the
 *  round a no-op). Requires at least half the blocks displaced. */
export function scrambled<T>(items: readonly T[], rand: Rand): T[] {
  if (items.length < 2) return [...items];
  const need = Math.ceil(items.length / 2);
  for (let attempt = 0; attempt < 8; attempt++) {
    const out = shuffle(items, rand);
    let displaced = 0;
    for (let i = 0; i < out.length; i++) {
      if (out[i] !== items[i]) displaced++;
    }
    if (displaced >= need) return out;
  }
  return [...items].reverse(); // deterministic last resort
}

/** Assemble round `round` for a run: pick a sentence, compute its timers
 *  from the difficulty curves, scramble the tray. */
export function makeRound(opts: {
  round: number;
  difficulty: DifficultyKey;
  rand: Rand;
  excludeIds: Set<number>;
}): RoundPlan {
  const { round, difficulty, rand, excludeIds } = opts;
  const { sentence, level } = pickSentence({ round, difficulty, rand, excludeIds });
  const words = sentence.blocks.length;
  return {
    sentence,
    level,
    round,
    studySecs: studySeconds(round, words, difficulty),
    buildSecs: buildSeconds(round, words, difficulty),
    tray: scrambled(sentence.blocks, rand),
  };
}

export interface ScoreBreakdown {
  chips: number;
  comboMult: number;
  tierMult: number;
  speedMult: number;
  diffMult: number;
  total: number;
}

/** Transparent scoring: chips × (combo × runTier × speed) × difficulty. */
export function scoreRound(opts: {
  wordCount: number;
  consecutiveCorrect: number; // correct taps in a row when the round ended
  consecutivePerfect: number; // perfect rounds BEFORE this one (tier entering)
  buildSecs: number;
  secsRemaining: number;
  difficulty: DifficultyKey;
}): ScoreBreakdown {
  const {
    wordCount,
    consecutiveCorrect,
    consecutivePerfect,
    buildSecs,
    secsRemaining,
    difficulty,
  } = opts;

  const chips = wordCount * BALANCE.chips.word; // pipeline strips punctuation
  const comboMult = BALANCE.combo.base + BALANCE.combo.perCorrectTap * consecutiveCorrect;
  const tierMult = runTierMult(consecutivePerfect);
  const speedMult = speedBonusMult(buildSecs > 0 ? Math.max(0, secsRemaining) / buildSecs : 0);
  const diffMult = BALANCE.difficulties[difficulty].scoreMult;
  const total = Math.round(chips * comboMult * tierMult * speedMult * diffMult);

  return { chips, comboMult, tierMult, speedMult, diffMult, total };
}

/** Game-over bonus: +10% of the run score per surviving heart. */
export function heartBonus(score: number, hearts: number): number {
  if (hearts <= 0) return 0;
  return Math.round((score * (BALANCE.heartBonusPctPerHeart / 100)) * hearts);
}
