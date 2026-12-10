// src/game/balance.ts — every tunable number for the game loop.
// Design intent: transparent Balatro-style math (chips x mult) with
// escalating time pressure. Playtest in Phase 2/3, tune numbers HERE only.

export type DifficultyKey = 'easy' | 'normal' | 'hard';

export interface DifficultyConfig {
  key: DifficultyKey;
  jp: string; // Japanese name — players learn 3 words for free
  romaji: string;
  en: string;
  hearts: number; // lives per run
  timeMult: number; // multiplies study + build timers
  scoreMult: number; // multiplies round score
  n4FromRound: number; // first round N4 sentences may appear (Infinity = never)
  blurb: string;
}

export const BALANCE = {
  difficulties: {
    easy: {
      key: 'easy',
      jp: 'ゆっくり',
      romaji: 'yukkuri',
      en: 'Easy',
      hearts: 3,
      timeMult: 1.4,
      scoreMult: 1.0,
      n4FromRound: Infinity,
      blurb: 'Take your time and learn the flow.',
    },
    normal: {
      key: 'normal',
      jp: 'ふつう',
      romaji: 'futsuu',
      en: 'Normal',
      hearts: 2,
      timeMult: 1.0,
      scoreMult: 1.5,
      n4FromRound: 8,
      blurb: 'The classic Kotoba challenge.',
    },
    hard: {
      key: 'hard',
      jp: 'いそぐ',
      romaji: 'isogu',
      en: 'Hard',
      hearts: 1,
      timeMult: 0.75,
      scoreMult: 2.0,
      n4FromRound: 1,
      blurb: 'One heart. All the glory.',
    },
  },

  // Timer curves (seconds). round is 1-based; wordCount = JP word blocks.
  study: { base: 4, perWord: 2.0, decayPerRound: 0.35, min: 4, max: 20 },
  build: { base: 3, perWord: 1.5, decayPerRound: 0.25, min: 5, max: 20 },

  // Scoring — round score = chips x (comboMult x runTier x speedBonus) x tierMult
  chips: { word: 10, punct: 5 },
  combo: { base: 1.0, perCorrectTap: 0.1 },
  runTiers: [1, 1.5, 2, 3, 5, 8],
  tierUpEvery: 2, // consecutive perfect rounds needed per tier step
  speedBonusPerQuarter: 0.5, // +0.5x per full 25% of build time remaining
  heartBonusPctPerHeart: 10, // game-over bonus per surviving heart
  wrongTapPenaltySec: 2, // seconds shaved off the build clock per wrong tap

  reviveHearts: 1, // hearts restored by the revive ad
  maxWordBlocks: 8,
  maxPunctBlocks: 2,
} satisfies {
  difficulties: Record<DifficultyKey, DifficultyConfig>;
  study: { base: number; perWord: number; decayPerRound: number; min: number; max: number };
  build: { base: number; perWord: number; decayPerRound: number; min: number; max: number };
  chips: { word: number; punct: number };
  combo: { base: number; perCorrectTap: number };
  runTiers: number[];
  tierUpEvery: number;
  speedBonusPerQuarter: number;
  heartBonusPctPerHeart: number;
  wrongTapPenaltySec: number;
  reviveHearts: number;
  maxWordBlocks: number;
  maxPunctBlocks: number;
};

export const DIFFICULTIES: readonly DifficultyKey[] = ['easy', 'normal', 'hard'];

/** The Recall quiz — its own dials (hearts, run length, pool floor).
 *  Scoring reuses the main game's transparent chips × combo × tier math
 *  via scoreRound() with no clock (speedMult 1), so the two modes feel
 *  like the same economy: blocks × 10 chips, combo climbs with a correct
 *  streak, the tier ladder climbs with consecutive perfect answers. */
export const RECALL = {
  hearts: 2,
  rounds: 10,
  optionCount: 3,
  minPool: 6, // fewer discovered sentences than this → the empty state
} as const;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** Seconds to memorize the EN<->JP mapping before round `round` (1-based). */
export function studySeconds(round: number, wordCount: number, d: DifficultyKey): number {
  const t = BALANCE.study;
  const raw = t.base + t.perWord * wordCount - t.decayPerRound * (round - 1);
  return clamp(raw, t.min, t.max) * BALANCE.difficulties[d].timeMult;
}

/** Seconds to tap the blocks in order, round `round` (1-based). */
export function buildSeconds(round: number, wordCount: number, d: DifficultyKey): number {
  const t = BALANCE.build;
  const raw = t.base + t.perWord * wordCount - t.decayPerRound * (round - 1);
  return clamp(raw, t.min, t.max) * BALANCE.difficulties[d].timeMult;
}

/** Run-tier multiplier from consecutive perfect rounds (no wrong taps, no timeouts). */
export function runTierMult(consecutivePerfect: number): number {
  const idx = Math.min(
    Math.floor(consecutivePerfect / BALANCE.tierUpEvery),
    BALANCE.runTiers.length - 1,
  );
  return BALANCE.runTiers[idx];
}

/** Speed bonus from the fraction of build time remaining (0..1). */
export function speedBonusMult(fractionRemaining: number): number {
  const quarters = Math.floor(clamp(fractionRemaining, 0, 1) * 4);
  return 1 + quarters * BALANCE.speedBonusPerQuarter;
}
