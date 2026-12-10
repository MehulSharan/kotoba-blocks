#!/usr/bin/env node
// sd-search.js — batch Tatoeba candidate search for the open dataset slots.
// Each slot: a target bucket (block count), a level, and a query built from
// the sentence's distinctive content words. Prints the top hits with EN
// translations so the curator (me) can pick a REAL sentence per slot.

const SLOTS = [
  // [label, level, blocks, query]
  ['パンを食べます', 'N5', 3, 'パン 食べます'],
  ['写真を撮ります', 'N5', 3, '写真 撮ります'],
  ['電気を消して', 'N5', 3, '電気 消して'],
  ['少し日本語が話せます', 'N5', 4, '日本語 話せます'],
  ['毎日日本語を勉強します', 'N5', 5, '毎日 勉強します'],
  ['今日はいい天気です', 'N5', 5, 'いい天気'],
  ['時間がないから急ぎましょう', 'N5', 5, '急ぎましょう'],
  ['昨日はとても寒かったです', 'N5', 5, '寒かったです'],
  ['トムはりんごが好きです', 'N5', 6, 'りんご 好きです'],
  ['明日友達と映画を見ます', 'N5', 6, '友達 映画'],
  ['私は毎朝七時に起きます', 'N5', 6, '起きます 毎朝'],
  ['この本はとても面白いです', 'N5', 6, 'この本 面白い'],
  ['日曜日に兄とサッカー', 'N5', 7, '日曜日 サッカー'],
  ['この電車は東京駅に', 'N5', 7, '電車 東京駅 行きます'],
  ['私の部屋にはテレビが', 'N5', 7, '部屋 テレビ ありません'],
  ['私は日本の音楽が大好き', 'N5', 8, '音楽 大好き'],
  ['明日の午後買い物', 'N5', 8, '買い物 行きます'],
  ['雨が降ったら出かけません', 'N4', 4, '雨 降ったら'],
  ['写真を撮らないで', 'N4', 4, '撮らないでください'],
  ['熱があるので休みます', 'N4', 5, '熱があるので'],
  ['スミスさんに電話', 'N4', 5, '電話 かけました'],
  ['電車が遅れたので', 'N4', 6, '電車 遅れたので'],
  ['彼女と結婚するつもり', 'N4', 6, '結婚 つもりです'],
  ['最近忙しくて休む時間', 'N4', 6, '忙しくて 時間 ありません'],
  ['彼は約束を守る人', 'N4', 7, '約束 守る'],
  ['漢字を覚えるのは大変', 'N4', 7, '漢字 覚える 大変'],
  ['部屋が暗いので電気', 'N4', 7, '暗いので 電気'],
  ['経験がなければ仕事', 'N4', 8, '経験 なければ'],
  ['頭が痛いので早く帰ります', 'N4', 8, '頭が痛いので'],
  ['疲れたので休んでもいい', 'N4', 8, '疲れたので 休んでも'],
];

async function search(q) {
  const url = `https://tatoeba.org/en/api_v0/search?query=${encodeURIComponent(q)}&from=jpn&to=eng`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'kotoba-blocks-dataset/0.2 (dev sandbox)' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = await res.json();
  return d.results || [];
}

(async () => {
  for (const [label, level, blocks, q] of SLOTS) {
    try {
      const rs = await search(q);
      console.log(`\n### ${label}  [${level}, want ${blocks} blocks]  q="${q}" (${rs.length} hits)`);
      for (const r of rs.slice(0, 6)) {
        const en = r.translations?.[0]?.[0]?.text ?? '-';
        const au = r.audios && r.audios.length ? '🔊' : ' ';
        console.log(`  ${r.id}${au} ${r.text}  ||  ${en}`);
      }
    } catch (e) {
      console.log(`\n### ${label} [${level}] q="${q}" -> ERROR ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 450));
  }
})();
