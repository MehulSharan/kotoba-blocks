#!/usr/bin/env node
// sd-build.js — verify the curated set against the live Tatoeba API and
// emit the app sentence banks. For each sentence:
//   - exact-text search must return the expected id (guards transcription
//     errors — a wrong id or edited text fails the build)
//   - t = Tatoeba's official direct EN translation when one exists; the
//     three tOrig sentences (Tatoeba has no EN) keep our translation —
//     and if Tatoeba HAS gained one, we adopt theirs
//   - audio = live audios array
// Then writes src/assets/data/sentences.{n5,n4}.json with honest meta.

const fs = require('fs');
const path = require('path');

const DATA = require('./sd-sentences.js');
const path = require('path');
const APP = path.join(__dirname, '..', 'src', 'assets', 'data');

async function fetchJson(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'kotoba-blocks-dataset/0.2 (dev sandbox)' },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

(async () => {
  const out = { N5: [], N4: [] };
  let fails = 0;
  for (const level of ['N5', 'N4']) {
    for (const s of DATA[level]) {
      const url = `https://tatoeba.org/en/api_v0/search?query=${encodeURIComponent(`"${s.text}"`)}&from=jpn&to=eng`;
      let rec = null;
      try {
        const d = await fetchJson(url);
        rec = (d.results || []).find((r) => r.id === s.id && r.text === s.text) || null;
      } catch (e) {
        console.log(`  ✗ ${s.text} — API ERROR ${e.message}`);
        fails++;
      }
      if (rec) {
        const en = rec.translations?.[0]?.[0];
        const audio = !!(rec.audios && rec.audios.length);
        let t = s.t;
        let note = 'official EN';
        if (en) {
          if (en.text !== s.t) {
            t = en.text;
            note = s.tOrig ? 'ADOPTED new official EN (was ours)' : `official EN (ours was: ${s.t})`;
          }
        } else {
          if (!s.tOrig) {
            console.log(`  ! ${s.text} — expected official EN but none found; keeping ours`);
          }
          note = 'our EN (Tatoeba has none)';
        }
        out[level].push({ id: rec.id, text: rec.text, t, audio, blocks: s.blocks });
        console.log(`  ✓ ${level} ${rec.id} ${rec.text} [${note}${audio ? ' · 🔊' : ''}]`);
      } else if (!rec && !s.id) {
        console.log(`  ✗ ${s.text} — no id in candidate (should not happen)`);
        fails++;
      } else {
        console.log(`  ✗ ${s.text} — id ${s.id} not found with exact text`);
        fails++;
      }
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  if (fails > 0) {
    console.log(`\nBUILD FAILED — ${fails} sentence(s) failed verification`);
    process.exit(1);
  }

  const built = new Date().toISOString().slice(0, 10);
  const meta = (level, n) => ({
    level,
    built,
    source:
      'Curated starter set v0.2.0 — real Tatoeba Project sentences (CC BY 2.0 FR, tatoeba.org), ' +
      'hand-tokenized into word blocks with readings and romaji; EN translations from Tatoeba where ' +
      `available, otherwise original. ${n} sentences.`,
    sentenceCount: n,
  });

  for (const [level, file] of [
    ['N5', 'sentences.n5.json'],
    ['N4', 'sentences.n4.json'],
  ]) {
    const payload = { meta: meta(level, out[level].length), sentences: out[level] };
    fs.writeFileSync(path.join(APP, file), JSON.stringify(payload, null, 1) + '\n');
    const hist = {};
    for (const s of out[level]) hist[s.blocks.length] = (hist[s.blocks.length] || 0) + 1;
    console.log(`\nwrote ${file}: ${out[level].length} sentences, block histogram ${JSON.stringify(hist)}`);
  }
})();
