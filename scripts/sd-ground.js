#!/usr/bin/env node
// sd-ground.js — ground every curated sentence against Tatoeba: exact-text
// search via the api_v0 endpoint, harvest the real sentence id, the
// official English translation, and whether audio exists. Writes
// sd-grounding.json (level -> text -> {id, t, audio} | null) for review;
// sd-build.js turns grounded candidates into the app banks.
//
// Rate-limit friendly: 400ms between calls, one retry on failure.

const fs = require('fs');
const path = require('path');

const CANDIDATES = require('./sd-sentences.js');
const OUT = path.join(__dirname, 'sd-grounding.json');

async function fetchJson(url) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'kotoba-blocks-dataset/0.2 (dev sandbox)' },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (attempt === 2) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

async function ground(text) {
  const q = encodeURIComponent(`"${text}"`);
  const url = `https://tatoeba.org/en/api_v0/search?query=${q}&from=jpn&to=eng`;
  const d = await fetchJson(url);
  const results = d.results || [];
  // prefer an exact-text match that carries a direct English translation
  const exact = results.filter((r) => r.text === text);
  const withEn = exact.find(
    (r) => r.translations && r.translations[0] && r.translations[0][0]
  );
  const pick = withEn || exact[0];
  if (!pick) return null;
  const en = pick.translations?.[0]?.[0];
  return {
    id: pick.id,
    t: en ? en.text : null,
    audio: !!(pick.audios && pick.audios.length),
  };
}

(async () => {
  const out = { N5: {}, N4: {} };
  let miss = 0;
  for (const level of ['N5', 'N4']) {
    for (const s of CANDIDATES[level]) {
      try {
        const g = await ground(s.text);
        out[level][s.text] = g;
        const mark = g ? `id=${g.id} audio=${g.audio} en=${g.t ? 'OK' : 'NONE'}` : 'MISS';
        if (!g) miss++;
        console.log(`[${level}] ${s.text} -> ${mark}`);
      } catch (e) {
        out[level][s.text] = { error: String(e) };
        miss++;
        console.log(`[${level}] ${s.text} -> ERROR ${e.message}`);
      }
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(`\n${miss} miss/error · grounding written to ${OUT}`);
})();
