#!/usr/bin/env node
// bank-fix.js — repairs the two systematic defects of the real pipeline
// banks, in place, verbatim otherwise:
//
//   node bank-fix.js <inDir> <outDir>        # repair + emit
//   node bank-fix.js --selftest <inDir>      # converter agreement report
//
// Fix 1 — romaji: 248 blocks carry romaji whose kana->romaji conversion
//   leaked kana (パーティー -> "paateぃぃ", ジェーン -> "jiぇぇn"). Every
//   non-ASCII romaji is regenerated from the block's own kana reading with
//   the Hepburn converter below, which follows the pipeline's own
//   conventions (おう -> "oo" as in こうえん -> kooen; ん before y/vowel ->
//   "n'" as in こんや -> kon'ya; っ doubles the next consonant as in
//   じゃっく -> jakku; ー repeats the previous vowel as in ろーま -> rooma).
//
// Fix 2 — glosses: ~4,200 blocks (95 distinct surfaces, ALL grammar /
//   sentence-final particles the vocab list has no entry for) ship with an
//   empty meaning. GRAMMAR_GLOSS below fills every surface we can gloss
//   with confidence; deliberately rare/ambiguous leftovers stay empty.
//
// Everything else — ids, texts, translations, audio flags, block order,
// field order (id,text,t,audio,blocks,n) — is preserved byte-for-byte.

const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------- Hepburn --
const DIGRAPH = {
  てぃ: 'ti', でぃ: 'di', とぅ: 'tu', どぅ: 'du', うぃ: 'wi', うぇ: 'we',
  しぇ: 'she', じぇ: 'je', ちぇ: 'che', つぁ: 'tsa', つぃ: 'tsi', つぇ: 'tse',
  つぉ: 'tso', ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo', いぇ: 'ye',
  ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo', ゔゅ: 'vyu',
};
const BASE = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'o', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ゔ: 'vu',
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
};
const SMALL = { ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゃ: 'ya', ゅ: 'yu', ょ: 'yo' };
const VOWELS = 'aiueo';

function hira(ch) {
  const c = ch.charCodeAt(0);
  return c >= 0x30a1 && c <= 0x30f6 ? String.fromCharCode(c - 0x60) : ch;
}

function toHepburn(reading, surface) {
  // particle readings come from the surface (kana は/へ are ALWAYS the
  // grammatical markers here — the nouns are kanji 歯/絵)
  if (surface === 'は') return 'wa';
  if (surface === 'へ') return 'e';
  if (reading === 'いう') return 'yuu'; // pipeline dict quirk (言う -> yuu)
  if (reading === 'おもう') return 'omou'; // morpheme-aware: 思う keeps ou
  const s = [...reading].map(hira).join('');
  let out = '';
  let i = 0;
  while (i < s.length) {
    const two = s.slice(i, i + 2);
    const one = s[i];
    // pipeline convention: お+う -> "oo" (どう->doo), え+い -> "ee" (えいご->eego)
    // EXCEPT the morpheme-aware ている family keeps "tei" (している -> shiteiru)
    if (one === 'う' && out.endsWith('o')) { out += 'o'; i += 1; continue; }
    const afterI = s[i + 1]; // undefined at end-of-reading — えい still -> "ee"
    if (
      one === 'い' && out.endsWith('e') &&
      !(afterI !== undefined && 'るまたなきいっ'.includes(afterI))
    ) { out += 'e'; i += 1; continue; } // ている/ていた/ていない/ていい… keep "ei"
    if (one === 'っ') {
      // double the leading consonant of the next mora (じゃっく -> jakku,
      // いっしょ -> issho, まっち -> matchi, みっつ -> mittsu)
      const n2 = s.slice(i + 1, i + 3);
      const n1 = s[i + 1];
      const next = DIGRAPH[n2] !== undefined ? DIGRAPH[n2]
        : BASE[n2] !== undefined ? BASE[n2]
        : BASE[n1] !== undefined ? BASE[n1]
        : SMALL[n1] !== undefined ? SMALL[n1] : '';
      if (next.startsWith('ch')) out += 't';
      else if (next.startsWith('ts')) out += 'ts';
      else if (next.startsWith('sh')) out += 's';
      else out += next[0] || '';
      i += 1;
      continue;
    }
    if (one === 'ー') {
      // repeat the last vowel written
      for (let k = out.length - 1; k >= 0; k--) {
        if (VOWELS.includes(out[k])) { out += out[k]; break; }
      }
      i += 1;
      continue;
    }
    if (one === 'ん') {
      const nxt = s[i + 1];
      // m-assimilation before ば/ぱ/ま rows (しんぱい -> shimpai, さんぽ -> sampo)
      out += nxt && 'ばびぶべぼぱぴぷぺぽまみむめも'.includes(nxt) ? 'm' : 'n';
      if (nxt && (VOWELS.includes(nxt) || 'ゃゅょやゆよ'.includes(nxt) || SMALL[nxt] !== undefined)) out += "'";
      i += 1;
      continue;
    }
    if (DIGRAPH[two] !== undefined) { out += DIGRAPH[two]; i += 2; continue; }
    if (BASE[two] !== undefined) { out += BASE[two]; i += 2; continue; }
    if (BASE[one] !== undefined) { out += BASE[one]; i += 1; continue; }
    if (SMALL[one] !== undefined) { out += SMALL[one]; i += 1; continue; }
    i += 1; // unknown char: drop (shouldn't happen — readings are gated kana)
  }
  return out;
}

// --------------------------------------------------------------- glosses --
const GRAMMAR_GLOSS = {
  って: '(casual quotative "said" / topic: "as for")',
  ば: '(conditional ~ば: if/when)',
  だっ: '(copula だ past stem — before たら/た)',
  じゃ: '(casual では: then / ~じゃない = isn\'t)',
  だけ: '(only; just)',
  なら: '(if it\'s ~; speaking of ~)',
  くらい: '(about; to the extent of ~)',
  だろう: '(probably; I guess)',
  ほど: '(to the extent that ~)',
  けど: '(but; although)',
  でしょう: '(probably; isn\'t it?)',
  でし: '(polite copula stem でし + た/ました)',
  て: '(te-form connector ~て)',
  かしら: '(I wonder ~)',
  なぁ: '(emphasis, drawn out)',
  でしょ: '(right? — casual でしょう)',
  なんて: '(such a thing as ~; what a ~!)',
  しか: '(only ~ + negative verb)',
  ちゃ: '(casual ては / ちゃう)',
  っけ: '(now, was it ~? — recalling)',
  い: '(sentence-final かい/だい softener)',
  たら: '(if/when ~ did)',
  し: '(and what\'s more; listing reasons)',
  さえ: '(even ~)',
  ぐらい: '(about; at least ~)',
  ばかり: '(just; nothing but ~)',
  ながら: '(while doing ~)',
  なんか: '(or something; casual thing)',
  こそ: '(it is ~ that ...; emphasis)',
  らしい: '(seems like; apparently)',
  ばっかり: '(nothing but ~ — casual)',
  ばっか: '(nothing but ~ — very casual)',
  けれど: '(but; although)',
  じゃん: '(isn\'t it! — casual)',
  ずつ: '(apiece; each)',
  づつ: '(apiece; each)',
  たって: '(even if ~ — casual)',
  たり: '(doing things like ~)',
  やら: '(~ and the like; or something)',
  だろ: '(probably, right? — casual)',
  どころ: '(far from ~ing)',
  ったら: '(~ really is!; emphatic topic)',
  もん: '(because! — childish)',
  さぁ: '(come on; well~)',
  とも: '(of course; indeed)',
  っきり: '(only; since then)',
  ねえ: '(right~? — drawn out)',
  ねぇ: '(right~? — drawn out)',
  のみ: '(only — formal)',
  よう: '(like ~; way of ~)',
  きり: '(only; just)',
  なり: '(or something like ~)',
  なんと: '(what a ~!; how ~)',
  程: '(to the extent that ~ — ほど)',
  つつ: '(while ~ing; although ~)',
  やがれ: '(rough imperative: do it!)',
  ちゅう: '(= という / の中 — casual)',
  ちっ: '(tch — annoyed click)',
  じゃあ: '(well then; in that case)',
  じゃぁ: '(well then; in that case)',
  たい: '(want to ~ — on a verb stem)',
  よー: '(emphasis — drawn out よ)',
  'よ〜': '(emphasis — drawn out よ)',
  ぜ: '(masculine sentence-final emphasis)',
  かぁ: '(question — drawn out)',
  かあ: '(question — drawn out)',
  だぁ: '(copula だ — drawn out)',
  など: '(and so on; such as)',
  すら: '(even — literary)',
  ねん: '(Kansai sentence-final copula)',
  もの: '(because ~ — sentence-final, soft)',
  ちゃぁ: '(casual ては / ちゃう)',
  だり: '(sometimes / being ~ — だったり)',
};

// ------------------------------------------------------------------ main --
function load(dir) {
  const out = {};
  for (const lvl of ['n5', 'n4']) {
    out[lvl] = JSON.parse(fs.readFileSync(path.join(dir, `sentences.${lvl}.json`), 'utf8'));
  }
  return out;
}

function selftest(dir) {
  const banks = load(dir);
  let total = 0, agree = 0;
  const disagree = new Map();
  for (const file of Object.values(banks)) {
    for (const s of file.sentences) {
      for (const b of s.blocks) {
        if (!/^[\x20-\x7E]*$/.test(b.ro)) continue; // only compare clean ones
        total++;
        const mine = toHepburn(b.r, b.s);
        if (mine === b.ro) agree++;
        else {
          const k = `${b.r} | theirs=${b.ro} | mine=${mine}`;
          disagree.set(k, (disagree.get(k) || 0) + 1);
        }
      }
    }
  }
  console.log(`self-test: ${agree}/${total} agreement (${(100 * agree / total).toFixed(3)}%)`);
  const top = [...disagree.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30);
  for (const [k, n] of top) console.log(`  ×${n}  ${k}`);
}

function fix(inDir, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const stats = { romajiFixed: 0, romajiSamples: [], glossFilled: 0, glossLeft: 0 };
  const banks = load(inDir);
  for (const [lvl, file] of Object.entries(banks)) {
    for (const s of file.sentences) {
      for (const b of s.blocks) {
        if (!/^[\x20-\x7E]*$/.test(b.ro)) {
          const fixedRo = toHepburn(b.r, b.s);
          if (stats.romajiSamples.length < 8) {
            stats.romajiSamples.push(`${b.s}: "${b.ro}" -> "${fixedRo}"`);
          }
          b.ro = fixedRo;
          stats.romajiFixed++;
        }
        if (b.m === '') {
          const g = GRAMMAR_GLOSS[b.s];
          if (g) { b.m = g; stats.glossFilled++; }
          else stats.glossLeft++;
        }
      }
    }
    file.meta.built = new Date().toISOString().slice(0, 10);
    file.meta.source += ' — bank-fix.js pass 1: romaji regenerated from readings (Hepburn), grammar-surface glosses filled';
    fs.writeFileSync(path.join(outDir, `sentences.${lvl}.json`), JSON.stringify(file));
  }
  console.log(`romaji fixed: ${stats.romajiFixed}`);
  for (const s of stats.romajiSamples) console.log(`   ${s}`);
  console.log(`glosses filled: ${stats.glossFilled}, left empty (rare/ambiguous): ${stats.glossLeft}`);
}

const [, , mode, a, b] = process.argv;
if (mode === '--selftest') selftest(a);
else if (mode && a) fix(mode, a);
else {
  console.error('usage: node bank-fix.js <inDir> <outDir>   |   node bank-fix.js --selftest <inDir>');
  process.exit(2);
}
