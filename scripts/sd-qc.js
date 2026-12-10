#!/usr/bin/env node
// sd-qc.js — quality gates for the emitted sentence banks. Fails loudly on
// any of:
//   1. schema  — every sentence/block has the right fields, non-empty
//   2. rebuild — blocks joined === text minus 、 and 。 (exact reconstruction)
//   3. unique  — block surfaces distinct within a sentence (unique solution)
//   4. buckets — block count 3..8, histogram matches the plan, every
//                size 3..8 non-empty in BOTH banks (the round ramp never
//                starves, and rounds 1-2 have real N5 variety)
//   5. ids     — unique positive integers across both banks
//   6. romaji  — printable ASCII only (no macrons, no full-width)
//   7. kana    — readings are kana-only (plus the long-vowel bar)
//   8. surface — no ASCII or 、。 inside block surfaces
//   9. text    — ends with 。, translation non-empty and sentence-final

const fs = require('fs');

const path = require('path');
const APP = path.join(__dirname, '..', 'src', 'assets', 'data');
const PLAN = { N5: { 3: 4, 4: 5, 5: 5, 6: 4, 7: 4, 8: 1 }, N4: { 3: 1, 4: 2, 5: 2, 6: 3, 7: 3, 8: 3 } };

let ok = true;
const fail = (msg) => { console.log('FAIL  ' + msg); ok = false; };
const pass = (msg) => console.log('PASS  ' + msg);

const banks = {};
for (const level of ['N5', 'N4']) {
  const f = JSON.parse(fs.readFileSync(`${APP}/sentences.${level.toLowerCase()}.json`, 'utf8'));
  banks[level] = f;

  // meta sanity
  const m = f.meta;
  if (!(m && m.level === level && m.built && m.source && m.sentenceCount === f.sentences.length)) {
    fail(`${level} meta broken: ${JSON.stringify(m)}`);
  } else {
    pass(`${level} meta (${m.sentenceCount} sentences, built ${m.built})`);
  }
}

const allIds = new Set();
const allTexts = new Set();

for (const [level, f] of Object.entries(banks)) {
  const hist = {};
  for (const s of f.sentences) {
    const where = `${level}#${s.id} ${s.text}`;

    // 1. schema
    if (typeof s.id !== 'number' || !Number.isInteger(s.id) || s.id <= 0) fail(`${where}: bad id`);
    if (typeof s.text !== 'string' || !s.text) fail(`${where}: bad text`);
    if (typeof s.t !== 'string' || !s.t) fail(`${where}: bad translation`);
    if (typeof s.audio !== 'boolean') fail(`${where}: bad audio flag`);
    if (!Array.isArray(s.blocks) || s.blocks.length < 3 || s.blocks.length > 8) {
      fail(`${where}: ${s.blocks.length} blocks (must be 3..8)`);
    }
    for (const b of s.blocks) {
      for (const k of ['s', 'r', 'ro', 'm']) {
        if (typeof b[k] !== 'string' || !b[k]) fail(`${where}: block field ${k} empty`);
      }
    }

    // 2. rebuild
    const rebuilt = s.blocks.map((b) => b.s).join('');
    const target = s.text.replace(/[、。]/g, '');
    if (rebuilt !== target) fail(`${where}: rebuild "${rebuilt}" != "${target}"`);

    // 3. unique surfaces
    const surf = s.blocks.map((b) => b.s);
    if (new Set(surf).size !== surf.length) fail(`${where}: duplicate block surfaces ${surf.join('|')}`);

    // 6/7/8. per-block character classes
    for (const b of s.blocks) {
      if (!/^[\x20-\x7E]+$/.test(b.ro)) fail(`${where}: romaji "${b.ro}" not ASCII`);
      if (!/^[\u3040-\u30FFー\s]+$/.test(b.r)) fail(`${where}: reading "${b.r}" not kana`);
      if (/[\x00-\x7F、。]/.test(b.s)) fail(`${where}: surface "${b.s}" has ASCII or punctuation`);
    }

    // 9. text/translation
    if (!/[。！？!?]$/.test(s.text)) fail(`${where}: text lacks terminal punctuation`);
    if (!/[.!?]$/.test(s.t)) fail(`${where}: translation lacks terminal punctuation: "${s.t}"`);

    // 5. global uniqueness
    if (allIds.has(s.id)) fail(`id ${s.id} appears twice (${where})`);
    allIds.add(s.id);
    if (allTexts.has(s.text)) fail(`text appears twice: ${where}`);
    allTexts.add(s.text);

    hist[s.blocks.length] = (hist[s.blocks.length] || 0) + 1;
  }

  // 4. buckets vs plan
  const plan = PLAN[level];
  const actual = JSON.stringify(hist);
  const expected = JSON.stringify(plan);
  if (actual === expected) {
    pass(`${level} bucket histogram matches plan: ${actual}`);
  } else {
    fail(`${level} bucket histogram ${actual} != plan ${expected}`);
  }
  for (let n = 3; n <= 8; n++) {
    if (!hist[n]) fail(`${level}: bucket ${n} EMPTY — a ramp round would starve`);
  }
}

// summary
const n5 = banks.N5.sentences.length;
const n4 = banks.N4.sentences.length;
if (n5 + n4 >= 30) pass(`bank size ${n5}+${n4} = ${n5 + n4} (≥30 per the Sweep D plan)`);
else fail(`bank too small: ${n5}+${n4} = ${n5 + n4} < 30`);

const withAudio = [...banks.N5.sentences, ...banks.N4.sentences].filter((s) => s.audio).length;
console.log(`INFO  ${withAudio} of ${n5 + n4} sentences have Tatoeba audio (flagged for a future phase)`);

console.log();
if (ok) {
  console.log('DATASET QC: ALL CHECKS PASS');
} else {
  console.log('DATASET QC: SOME CHECKS FAILED — see FAIL lines above');
  process.exit(1);
}
