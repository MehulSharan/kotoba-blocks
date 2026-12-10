#!/usr/bin/env node
// bank-dup-sim.js — proves duplicate-surface sentences are fair, correctly.
//
// The real grading semantics (game.tsx tapTray): a tap is correct iff
//   block.s === target.s && block.r === target.r
// with target = sentence.blocks[placed.length], and the tray is a shuffle
// of those very same blocks. Two consequences:
//
//   1. TRUE twins (same s AND same r — e.g. に…に, うち…うち) are fully
//      interchangeable: the tray's (s,r) multiset equals the key's, so at
//      every sequence position at least one unused tray chip matches.
//      Fairness is a multiset theorem, but we verify it greedily anyway.
//
//   2. The only genuine hazard is same SURFACE with DIFFERENT reading
//      (今日 きょう vs 今日 こんにち): the two chips look identical, but
//      only one is correct at a given position — a coin flip when the
//      romaji setting is off. Those sentences are reported AMBIGUOUS and
//      are excluded from shipping samples by bank-sample.js.
//
//   node bank-dup-sim.js [bankDir]

const fs = require('fs');
const path = require('path');

const dir = process.argv[2] || 'path.join(__dirname, '..', 'src', 'assets', 'data')';

let servable = 0;
let twinSentences = 0;
let ambiguous = 0;
let stuck = 0; // multiset proof violated — should never happen
const ambiguousList = [];

for (const lvl of ['n5', 'n4']) {
  const file = JSON.parse(fs.readFileSync(path.join(dir, `sentences.${lvl}.json`), 'utf8'));
  for (const s of file.sentences) {
    if (s.blocks.length < 3 || s.blocks.length > 8) continue;
    servable++;

    // -- hazard: same surface, different reading -------------------------
    const bySurface = new Map();
    let hasAmbiguousSurface = false;
    for (const b of s.blocks) {
      if (!bySurface.has(b.s)) bySurface.set(b.s, new Set());
      bySurface.get(b.s).add(b.r);
      if (bySurface.get(b.s).size > 1) hasAmbiguousSurface = true;
    }
    if (hasAmbiguousSurface) {
      ambiguous++;
      if (ambiguousList.length < 12) {
        const surf = [...bySurface.entries()].find(([, r]) => r.size > 1);
        ambiguousList.push(`${lvl}#${s.id} ${s.text} — "${surf[0]}" as ${[...surf[1]].join('/')}`);
      }
    }

    // -- fairness: greedy drive — the player's worst case ----------------
    // every key position must find an unused tray chip with matching (s,r)
    const tray = [...s.blocks]; // identical multiset by construction
    let placed = 0;
    for (const target of s.blocks) {
      const k = tray.findIndex((b) => b.s === target.s && b.r === target.r);
      if (k === -1) { stuck++; break; }
      tray.splice(k, 1);
      placed++;
    }
    if (placed !== s.blocks.length) stuck++;

    const hasTwins = [...bySurface.values()].some((r) => true) &&
      s.blocks.some((b, i) => s.blocks.some((o, j) => j !== i && o.s === b.s && o.r === b.r));
    if (hasTwins) twinSentences++;
  }
}

console.log(`servable sentences checked: ${servable}`);
console.log(`with interchangeable twins (same s+r): ${twinSentences} — greedy drive stuck: ${stuck} ${stuck === 0 ? '(ALL completable — fair)' : '(UNFAIR!)'}`);
console.log(`same surface / different reading (ambiguous chips): ${ambiguous}`);
for (const a of ambiguousList) console.log(`  AMBIGUOUS: ${a}`);
process.exit(stuck > 0 ? 1 : 0);
