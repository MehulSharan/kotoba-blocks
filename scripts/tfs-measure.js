// tfs-measure.js — one snapshot of the fixed-stage geometry: rects +
// computed opacity of every word cell on screen (tray cells, slot
// skeleton cells, study cards), plus the English prompt, phase label,
// READY button presence, combo lane and payout-plate presence. `pw` = the
// PARENT box width — for slot instances that's the visible tile/outline
// itself (what the zero-leak uniformity check measures). Returns compact
// JSON.
// Dataset-agnostic: the rig pins the run seed (window.__KB_RUN_SEED) and
// posts the predicted round-1 deal to window.__KB_DEAL = {words, t} (from
// scripts/sd-deal.js) before pressing PLAY. Fallbacks keep a manual run
// readable.
(() => {
  const d = (typeof window !== 'undefined' && window.__KB_DEAL) || null;
  const words = (d && d.words) || ['学校', 'へ', '行きます'];
  const enText = (d && d.t) || 'I go to school.';
  const leaf = Array.from(document.querySelectorAll('div')).filter(
    (el) => el.children.length === 0
  );
  const cells = leaf
    .filter((el) => words.includes(el.textContent.trim()))
    .map((el) => {
      const r = el.getBoundingClientRect();
      const p = el.parentElement ? el.parentElement.getBoundingClientRect() : r;
      return {
        w: el.textContent.trim(),
        x: Math.round(r.x * 10) / 10,
        y: Math.round(r.y * 10) / 10,
        wd: Math.round(r.width * 10) / 10,
        ht: Math.round(r.height * 10) / 10,
        pw: Math.round(p.width * 10) / 10,
        o: getComputedStyle(el).opacity,
      };
    });
  const en = leaf.find((el) => el.textContent.trim() === enText);
  const chips = leaf.filter((el) => el.textContent.trim() === 'CHIPS').length;
  const combo = leaf.some((el) => /combo ×/.test(el.textContent));
  const clutch = leaf.some((el) => /CLUTCH/.test(el.textContent));
  const ready = leaf.some((el) => el.textContent.trim() === 'READY');
  const phase = leaf
    .map((el) => el.textContent.trim())
    .filter((t) => /^(MEMORIZE|BUILD|ROUND CLEAR|GAME OVER|TIME)/.test(t));
  return JSON.stringify({
    en: en ? Math.round(en.getBoundingClientRect().y) : null,
    cells,
    chips,
    combo,
    clutch,
    ready,
    phase,
  });
})()
