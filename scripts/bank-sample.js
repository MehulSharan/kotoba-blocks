#!/usr/bin/env node
// bank-sample.js — emits the SHIPPED app asset from the fixed full banks:
// a stratified per-bucket sample, deterministically seeded.
//
//   node bank-sample.js <inDir> <outDir> [--per-bucket 150] [--seed 313131]
//
// Why sample at all: the full banks are 27.2MB of JSON (20.2MB even after
// dropping the >8-block sentences the engine can never serve). A run uses
// 10 sentences; 150 per bucket × 6 buckets × 2 levels = 1,800 sentences is
// ~180 runs of unique content and ~1.1MB — the right trade for a 3MB app
// that targets 360x640-class Android phones. The full fixed banks stay the
// master: rerun this script with a different --seed to rotate content.
//
// Quality filters (a sentence must pass ALL to be a candidate):
//   3..8 blocks · rebuilds exactly from its text · ASCII romaji · kana
//   readings · clean surfaces · every block glossed (m non-empty)
// Duplicate block surfaces are NOT filtered — the game grades taps by
// surface+reading (game.tsx tapTray), so identical twins are interchangeable
// and every valid arrangement passes. bank-dup-sim.js proves it.

const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const inDir = argv[0];
const outDir = argv[1];
const perBucket = parseInt((argv.find((a, i) => argv[i - 1] === '--per-bucket')) || '150', 10);
const seed = parseInt((argv.find((a, i) => argv[i - 1] === '--seed')) || '313131', 10);
if (!inDir || !outDir) {
  console.error('usage: node bank-sample.js <inDir> <outDir> [--per-bucket N] [--seed N]');
  process.exit(2);
}

// same RNG as the app (rng.ts) so the pipeline is reproducible end-to-end
function mulberry32(a) {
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

const STRIP_A = /[、。「」『』…‥？！?!\s]/g;
const STRIP_B = /[、。「」『』…‥・？！?!\s]/g;
const SURFACE_OK = /^[\u3040-\u30ff\u3400-\u9fff\u3005\u301c\u{20000}-\u{2a6df}]+$/u;
const READING_OK = /^[ぁ-んァ-ヶヴー]+$/;

function playable(s) {
  if (s.blocks.length < 3 || s.blocks.length > 8) return false;
  const join = s.blocks.map((b) => b.s).join('');
  if (join !== s.text.replace(STRIP_A, '') && join !== s.text.replace(STRIP_B, '')) return false;
  // same surface with two different readings (人 as ひと/にん) would show
  // identical chips where only one is correct — a coin flip with romaji
  // off. Excluded; only 7 such sentences exist in the full banks.
  const readBySurface = new Map();
  for (const b of s.blocks) {
    const seen = readBySurface.get(b.s);
    if (seen === undefined) readBySurface.set(b.s, b.r);
    else if (seen !== b.r) return false;
  }
  for (const b of s.blocks) {
    if (!SURFACE_OK.test(b.s) || !READING_OK.test(b.r)) return false;
    if (!/^[\x20-\x7E]*$/.test(b.ro)) return false;
    if (!b.m) return false; // fully glossed only
  }
  return true;
}

fs.mkdirSync(outDir, { recursive: true });
const rand = mulberry32(seed);
let totalBytes = 0;
for (const lvl of ['n5', 'n4']) {
  const file = JSON.parse(fs.readFileSync(path.join(inDir, `sentences.${lvl}.json`), 'utf8'));
  const buckets = new Map();
  const rejected = { unplayable: 0, unglossed: 0 };
  for (const s of file.sentences) {
    if (!playable(s)) {
      if (s.blocks.length >= 3 && s.blocks.length <= 8 && s.blocks.some((b) => !b.m)) rejected.unglossed++;
      else rejected.unplayable++;
      continue;
    }
    const n = s.blocks.length;
    if (!buckets.has(n)) buckets.set(n, []);
    buckets.get(n).push(s);
  }
  const picked = [];
  const hist = {};
  for (let n = 3; n <= 8; n++) {
    const pool = buckets.get(n) || [];
    const take = shuffle(pool, rand).slice(0, perBucket);
    hist[n] = `${take.length}/${pool.length}`;
    picked.push(...take);
  }
  // deterministic presentation order: sort by id
  picked.sort((a, b) => a.id - b.id);
  const out = {
    meta: {
      level: file.meta.level,
      built: new Date().toISOString().slice(0, 10),
      source: `${file.meta.source} — stratified sample ${perBucket}/bucket (seed ${seed}) via bank-sample.js; full bank remains the master`,
      sentenceCount: picked.length,
    },
    sentences: picked,
  };
  const json = JSON.stringify(out);
  fs.writeFileSync(path.join(outDir, `sentences.${lvl}.json`), json);
  totalBytes += Buffer.byteLength(json);
  console.log(`${lvl.toUpperCase()}: ${picked.length} sentences  (bucket picked/pool: ${JSON.stringify(hist)})`);
  console.log(`   rejected: ${rejected.unplayable} unplayable (rebuild/charset), ${rejected.unglossed} partially unglossed`);
}
console.log(`total asset size: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
