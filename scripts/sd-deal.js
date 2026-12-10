#!/usr/bin/env node
// sd-deal.js — offline predictor of the engine's round deals. Replicates
// src/game/{rng, sentences, engine}.ts exactly (mulberry32, wordWindow,
// pickSentence, scrambled) against the SAME JSON banks the app bundles.
// Given (seed, difficulty, rounds) it prints the deal for every round:
// id, level, text, EN, ordered block surfaces (the answer key), the
// scrambled tray order, and the build clock.
//
// The Android frame-audit rig drives the REAL game with the pinned seed
// and asserts the dealt words match this prediction — if they ever
// diverge, the replication is wrong and the rig says so (self-verifying).
//
// Usage: node sd-deal.js [--json] <seed> <easy|normal|hard> [rounds]
//        --json emits the whole deal map as one JSON object (rig mode)

const fs = require('fs');

const path = require('path');
const APP = path.join(__dirname, '..', 'src', 'assets', 'data');
const BALANCE = {
  difficulties: {
    easy: { n4FromRound: Infinity, timeMult: 1.4 },
    normal: { n4FromRound: 8, timeMult: 1.0 },
    hard: { n4FromRound: 1, timeMult: 0.75 },
  },
  maxWordBlocks: 8,
  study: { base: 4, perWord: 2.0, decayPerRound: 0.35, min: 4, max: 20 },
  build: { base: 3, perWord: 1.5, decayPerRound: 0.25, min: 5, max: 20 },
};

// ---- rng.ts -----------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, rand) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---- sentences.ts ------------------------------------------------------
function buildBank(file, level) {
  const byWordCount = new Map();
  for (const s of file.sentences) {
    const n = s.blocks.length;
    if (n < 3 || n > BALANCE.maxWordBlocks) continue;
    if (!byWordCount.has(n)) byWordCount.set(n, []);
    byWordCount.get(n).push(s);
  }
  return { level, byWordCount };
}

function wordWindow(round) {
  if (round <= 2) return [3, 4];
  if (round <= 4) return [4, 5];
  if (round <= 6) return [5, 6];
  if (round <= 9) return [6, 7];
  return [7, BALANCE.maxWordBlocks];
}

function pickSentence({ round, difficulty, rand, excludeIds }, banks) {
  const d = BALANCE.difficulties[difficulty];
  const [n5, n4] = banks;
  const preferred = round >= d.n4FromRound && rand() < 0.25 ? n4 : n5;

  const tryBucket = (bank, n) => {
    const bucket = bank.byWordCount.get(n);
    if (!bucket || bucket.length === 0) return null;
    for (let i = 0; i < 8; i++) {
      const s = bucket[Math.floor(rand() * bucket.length)];
      if (!excludeIds.has(s.id)) return s;
    }
    return bucket[Math.floor(rand() * bucket.length)];
  };

  const range = (lo, hi) => {
    const out = [];
    for (let n = lo; n <= hi; n++) out.push(n);
    return out;
  };
  const [lo, hi] = wordWindow(round);
  const sizes = [...range(lo, hi), ...range(hi + 1, BALANCE.maxWordBlocks), ...range(3, lo - 1)];
  for (const n of sizes) {
    for (const bank of [preferred, preferred === n5 ? n4 : n5]) {
      const s = tryBucket(bank, n);
      if (s) return { sentence: s, level: bank.level };
    }
  }
  const anyBucket = [...n5.byWordCount.values()][0];
  return { sentence: anyBucket[0], level: 'N5' };
}

// ---- engine.ts ---------------------------------------------------------
function scrambled(items, rand) {
  if (items.length < 2) return [...items];
  const need = Math.ceil(items.length / 2);
  for (let attempt = 0; attempt < 8; attempt++) {
    const out = shuffle(items, rand);
    let displaced = 0;
    for (let i = 0; i < out.length; i++) if (out[i] !== items[i]) displaced++;
    if (displaced >= need) return out;
  }
  return [...items].reverse();
}

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

// ---- driver ------------------------------------------------------------
const args = process.argv.slice(2).filter((a) => a !== '--json');
const jsonMode = process.argv.includes('--json');
const seed = Number(args[0] ?? 20260101);
const difficulty = args[1] ?? 'easy';
const rounds = Number(args[2] ?? 12);

const banks = [
  buildBank(JSON.parse(fs.readFileSync(`${APP}/sentences.n5.json`, 'utf8')), 'N5'),
  buildBank(JSON.parse(fs.readFileSync(`${APP}/sentences.n4.json`, 'utf8')), 'N4'),
];

const rand = mulberry32(seed);
const excludeIds = new Set();
const deals = [];
for (let r = 1; r <= rounds; r++) {
  const { sentence, level } = pickSentence({ round: r, difficulty, rand, excludeIds }, banks);
  excludeIds.add(sentence.id);
  const words = sentence.blocks.length;
  const tray = scrambled(sentence.blocks, rand);
  const buildSecs =
    clamp(BALANCE.build.base + BALANCE.build.perWord * words - BALANCE.build.decayPerRound * (r - 1),
      BALANCE.build.min, BALANCE.build.max) * BALANCE.difficulties[difficulty].timeMult;
  const studySecs =
    clamp(BALANCE.study.base + BALANCE.study.perWord * words - BALANCE.study.decayPerRound * (r - 1),
      BALANCE.study.min, BALANCE.study.max) * BALANCE.difficulties[difficulty].timeMult;
  deals.push({
    round: r,
    level,
    id: sentence.id,
    text: sentence.text,
    t: sentence.t,
    words: sentence.blocks.map((b) => b.s),
    tray: tray.map((b) => b.s),
    studySecs: Math.round(studySecs * 10) / 10,
    buildSecs: Math.round(buildSecs * 10) / 10,
  });
}

if (jsonMode) {
  console.log(JSON.stringify({ seed, difficulty, deals }));
} else {
  for (const d of deals) {
    console.log(`r${d.round} [${d.level}] ${d.text}  (${d.words.length} blocks, build ${d.buildSecs}s)`);
    console.log(`     key:  ${d.words.join(' | ')}`);
    console.log(`     tray: ${d.tray.join(' | ')}`);
  }
}
