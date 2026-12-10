// src/game/rng.ts — seeded randomness so every run is reproducible from its seed.
// Bug reports become actionable: "run seed 12345, round 7" replays exactly.

export type Rand = () => number;

/** mulberry32 — tiny, fast, good-enough PRNG. */
export function mulberry32(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates shuffle (returns a new array). */
export function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function pickRandom<T>(items: readonly T[], rand: Rand): T {
  return items[Math.floor(rand() * items.length)];
}

/** A fresh seed for a new run. A test rig may pin it by setting
 *  `globalThis.__KB_RUN_SEED` before the game screen mounts — then every
 *  round pick is reproducible on ANY dataset (same pattern as review's
 *  window.__srsLog). Unset = the honest time-random seed. */
export function makeRunSeed(): number {
  const w = globalThis as { __KB_RUN_SEED?: unknown };
  const pinned = w.__KB_RUN_SEED;
  if (typeof pinned === 'number' && Number.isFinite(pinned)) {
    return pinned >>> 0;
  }
  return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
}
