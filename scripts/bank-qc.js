#!/usr/bin/env node
// bank-qc.js — quality gates for the REAL pipeline sentence banks
// (22,767 N5 / 23,344 N4). Path-parameterized so it runs on any machine:
//
//   node bank-qc.js <bankDir> [--strict]
//
//   <bankDir> holds sentences.n5.json + sentences.n4.json
//   --strict  exit non-zero on ANY hard gate with count > 0
//
// Gates (hard): schema · rebuild · surface charset · reading charset ·
//               romaji ASCII · unique ids (+cross-bank) · unique texts (+cross)
// Report-only:  empty glosses · n-field drift · block-count histogram
//
// The rebuild gate strips 、。「」『』…‥？！?! and whitespace from the text and
// requires blocks.join('') to match; a second pass also strips ・ to accept
// proper-name separators that legitimately live INSIDE a surface
// (リオ・デ・ジャネイロ). Sentences that fail both passes have dropped
// tokens (vocab misses in the pipeline) and are unplayable.

const fs = require('fs');
const path = require('path');

const dir = process.argv[2];
const strict = process.argv.includes('--strict');
if (!dir) {
  console.error('usage: node bank-qc.js <bankDir> [--strict]');
  process.exit(2);
}

const STRIP_A = /[、。「」『』…‥？！?!\s]/g;
const STRIP_B = /[、。「」『』…‥・？！?!\s]/g; // also strips ・
// kana + long-vowel bar + name-dot + CJK ideographs + 々 (iteration mark,
// 時々/蝶々) + 〜 (wave dash) — rejects ASCII and 、。「」 etc.
const SURFACE_OK = /^[\u3040-\u30ff\u3400-\u9fff\u3005\u301c\u{20000}-\u{2a6df}]+$/u;
const READING_OK = /^[ぁ-んァ-ヶヴー]+$/;

let hardFails = 0;
const hard = (name, count, samples) => {
  const tag = count > 0 ? (strict ? 'FAIL' : 'WARN') : 'PASS';
  if (strict && count > 0) hardFails++;
  console.log(`${tag}  ${name}: ${count}`);
  for (const s of samples || []) console.log(`      ${s}`);
};
const soft = (name, msg) => console.log(`INFO  ${name}: ${msg}`);

const levels = {};
for (const lvl of ['n5', 'n4']) {
  const p = path.join(dir, `sentences.${lvl}.json`);
  if (!fs.existsSync(p)) continue;
  levels[lvl] = JSON.parse(fs.readFileSync(p, 'utf8'));
}
if (!levels.n5 || !levels.n4) {
  console.error('need both sentences.n5.json and sentences.n4.json in ' + dir);
  process.exit(2);
}

const seenIds = new Set();
const seenTexts = new Set();

for (const [lvl, file] of Object.entries(levels)) {
  console.log(`\n===== ${lvl.toUpperCase()} — ${file.sentences.length} sentences =====`);
  const ss = file.sentences;
  const counts = { schema: [], rebuild: [], surface: [], reading: [], romaji: [], iddup: [], textdup: [], ndrift: [] };
  let emptyGlossBlocks = 0;
  const emptyGlossSurfaces = new Set();
  const hist = {};

  for (const s of ss) {
    const n = s.blocks.length;
    hist[n] = (hist[n] || 0) + 1;
    const bad = (list, msg) => list.push(`${lvl}#${s.id} ${s.text}: ${msg}`);

    if (!(Number.isInteger(s.id) && s.id > 0)) bad(counts.schema, 'bad id');
    if (typeof s.text !== 'string' || !s.text) bad(counts.schema, 'bad text');
    if (typeof s.t !== 'string' || !s.t) bad(counts.schema, 'bad translation');
    if (typeof s.audio !== 'boolean') bad(counts.schema, 'bad audio flag');
    if (!Array.isArray(s.blocks) || s.blocks.length < 3) bad(counts.schema, `${s.blocks && s.blocks.length} blocks`);
    if (s.n !== undefined && s.n !== n) bad(counts.ndrift, `n=${s.n} but blocks=${n}`);

    for (const b of s.blocks) {
      for (const k of ['s', 'r', 'ro']) {
        if (typeof b[k] !== 'string' || !b[k]) bad(counts.schema, `block field ${k} empty`);
      }
      if (typeof b.m !== 'string') bad(counts.schema, 'block field m not a string');
      if (!SURFACE_OK.test(b.s)) bad(counts.surface, `surface "${b.s}"`);
      if (!READING_OK.test(b.r)) bad(counts.reading, `reading "${b.r}" (surface ${b.s})`);
      if (!/^[\x20-\x7E]*$/.test(b.ro)) bad(counts.romaji, `romaji "${b.ro}" (surface ${b.s}, reading ${b.r})`);
      if (b.m === '') { emptyGlossBlocks++; emptyGlossSurfaces.add(b.s); }
    }

    const join = s.blocks.map((b) => b.s).join('');
    const a = s.text.replace(STRIP_A, '');
    const b2 = s.text.replace(STRIP_B, '');
    if (join !== a && join !== b2) bad(counts.rebuild, `text "${s.text}" vs blocks "${join}"`);

    const idKey = s.id;
    if (seenIds.has(idKey)) bad(counts.iddup, `id ${s.id} already seen`);
    seenIds.add(idKey);
    const textKey = s.text;
    if (seenTexts.has(textKey)) bad(counts.textdup, `text already seen`);
    seenTexts.add(textKey);
  }

  hard('schema violations', counts.schema.length, counts.schema.slice(0, 5));
  hard('reconstruction mismatches (dropped tokens)', counts.rebuild.length, counts.rebuild.slice(0, 5));
  hard('surface charset violations', counts.surface.length, counts.surface.slice(0, 5));
  hard('reading charset violations', counts.reading.length, counts.reading.slice(0, 5));
  hard('non-ASCII romaji', counts.romaji.length, counts.romaji.slice(0, 5));
  hard('duplicate ids', counts.iddup.length, counts.iddup.slice(0, 5));
  hard('duplicate texts', counts.textdup.length, counts.textdup.slice(0, 5));
  soft('empty glosses', `${emptyGlossBlocks} blocks, ${emptyGlossSurfaces.size} distinct surfaces`);
  soft('n-field drift', counts.ndrift.length === 0 ? 'none' : counts.ndrift.slice(0, 3).join(' | '));
  soft('block histogram', JSON.stringify(hist));
}

console.log(strict ? `\n${hardFails === 0 ? 'ALL HARD GATES CLEAN' : hardFails + ' HARD GATE(S) FAILED'}` : '\n(report mode — rerun with --strict to enforce)');
process.exit(strict && hardFails > 0 ? 1 : 0);
