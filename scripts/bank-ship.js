#!/usr/bin/env node
// bank-ship.js — emits the SHIPPED app asset from the fixed full banks,
// keeping EVERY playable sentence (the keep-all policy — the user's
// decision: full 35k collection over the 900KB sample, ~17MB asset).
//
//   node bank-ship.js <inDir> <outDir>
//
// Same quality gates as bank-sample.js (a sentence must pass ALL):
//   3..8 blocks · rebuilds exactly from its text · ASCII romaji · kana
//   readings · clean surfaces · every block glossed (m non-empty) · no
//   same-surface-with-two-readings (identical chips where only one is
//   correct — a coin flip with romaji off)
// The only difference is the policy: bank-sample.js keeps 150/bucket,
// this script keeps the whole pool, sorted by id. bank-dup-sim.js proves
// duplicate-surface sentences (に…に) remain completable (taps are graded
// by surface+reading, so twins are interchangeable).

const fs = require('fs');
const path = require('path');

const inDir = process.argv[2];
const outDir = process.argv[3];
if (!inDir || !outDir) {
  console.error('usage: node bank-ship.js <inDir> <outDir>');
  process.exit(2);
}

const STRIP_A = /[、。「」『』…‥？！?!\s]/g;
const STRIP_B = /[、。「」『』…‥・？！?!\s]/g;
const SURFACE_OK = /^[\u3040-\u30ff\u3400-\u9fff\u3005\u301c\u{20000}-\u{2a6df}]+$/u;
const READING_OK = /^[ぁ-んァ-ヶヴー]+$/;

// why a sentence was kept out — reported per level with counts + samples
function judge(s) {
  const n = s.blocks.length;
  if (n < 3 || n > 8) return 'wrongBlockCount'; // engine serves 3..8 only
  const join = s.blocks.map((b) => b.s).join('');
  if (join !== s.text.replace(STRIP_A, '') && join !== s.text.replace(STRIP_B, '')) {
    return 'rebuildMismatch'; // dropped tokens — unplayable
  }
  const readBySurface = new Map();
  for (const b of s.blocks) {
    const seen = readBySurface.get(b.s);
    if (seen === undefined) readBySurface.set(b.s, b.r);
    else if (seen !== b.r) return 'ambiguousChips'; // 人 as ひと/にん
  }
  for (const b of s.blocks) {
    if (!SURFACE_OK.test(b.s)) return 'badSurface';
    if (!READING_OK.test(b.r)) return 'badReading';
    if (!/^[\x20-\x7E]*$/.test(b.ro)) return 'badRomaji';
    if (!b.m) return 'unglossed';
  }
  return null; // keep
}

fs.mkdirSync(outDir, { recursive: true });
let totalBytes = 0;
const grand = { kept: 0, excluded: {} };
for (const lvl of ['n5', 'n4']) {
  const file = JSON.parse(fs.readFileSync(path.join(inDir, `sentences.${lvl}.json`), 'utf8'));
  const kept = [];
  const excluded = {};
  const exSample = {};
  for (const s of file.sentences) {
    const why = judge(s);
    if (why) {
      excluded[why] = (excluded[why] || 0) + 1;
      if (!exSample[why]) exSample[why] = s.text;
      continue;
    }
    kept.push(s);
  }
  kept.sort((a, b) => a.id - b.id); // deterministic presentation order
  const out = {
    meta: {
      level: file.meta.level,
      built: new Date().toISOString().slice(0, 10),
      source: `${file.meta.source} — full playable set via bank-ship.js (keep-all: every sentence that passes the 7 gates)`,
      sentenceCount: kept.length,
    },
    sentences: kept,
  };
  const json = JSON.stringify(out);
  fs.writeFileSync(path.join(outDir, `sentences.${lvl}.json`), json);
  totalBytes += Buffer.byteLength(json);
  const hist = {};
  for (const s of kept) hist[s.blocks.length] = (hist[s.blocks.length] || 0) + 1;
  console.log(`${lvl.toUpperCase()}: kept ${kept.length}/${file.sentences.length}  (buckets 3..8: ${JSON.stringify(hist)})`);
  for (const [why, count] of Object.entries(excluded)) {
    console.log(`   excluded ${count} × ${why}  (e.g. ${exSample[why]})`);
    grand.excluded[why] = (grand.excluded[why] || 0) + count;
  }
  grand.kept += kept.length;
}
console.log(`TOTAL kept: ${grand.kept}  excluded: ${JSON.stringify(grand.excluded)}`);
console.log(`total asset size: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
