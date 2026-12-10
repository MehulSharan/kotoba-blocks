// sa-measure.js — sweep-A behavioral snapshot (sentence-agnostic, unlike
// tfs-measure.js): the phase label, visible tray words (bottom band —
// enough to tap any word and skip/extend a phase), the hearts row (❤️/🤍
// leaf counts), the CLUTCH badge, results-screen text, and the timer
// fill: width as a % of its track plus its LIVE computed opacity. The
// shell samples that opacity repeatedly to prove the urgency pulse.
(() => {
  const leaf = Array.from(document.querySelectorAll('div')).filter(
    (el) => el.children.length === 0
  );
  const txt = (el) => el.textContent.trim();
  const phase = leaf
    .map(txt)
    .filter((t) => /^(MEMORIZE|BUILD|ROUND CLEAR|GAME OVER|TIME)/.test(t));
  const tray = leaf
    .filter((el) => {
      const t = txt(el);
      if (!t || t.length > 8 || !/[^\x00-\x7F]/.test(t)) return false;
      const r = el.getBoundingClientRect();
      return r.y > 600 && getComputedStyle(el).opacity !== '0';
    })
    .map((el) => {
      const r = el.getBoundingClientRect();
      return {
        w: txt(el),
        x: Math.round(r.x),
        y: Math.round(r.y),
        wd: Math.round(r.width),
        ht: Math.round(r.height),
      };
    });
  const hearts = {
    alive: leaf.filter((el) => /^❤/.test(txt(el))).length,
    dead: leaf.filter((el) => /^🤍/.test(txt(el))).length,
  };
  const clutch = leaf.some((el) => /CLUTCH/.test(txt(el)));
  const ready = leaf.some((el) => txt(el) === 'READY');
  const resultsish = leaf.some((el) => /points|Run complete|NEW BEST/.test(txt(el)));
  // The timer fill: the only ~10px-tall childless div in the top band.
  const fills = leaf
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.height > 9 && r.height < 11 && r.width > 4 && r.y < 320;
    })
    .map((el) => {
      const r = el.getBoundingClientRect();
      const p = el.parentElement ? el.parentElement.getBoundingClientRect() : r;
      return {
        w: Math.round(r.width * 10) / 10,
        pw: Math.round(p.width * 10) / 10,
        o: Math.round(parseFloat(getComputedStyle(el).opacity) * 1000) / 1000,
      };
    });
  return JSON.stringify({ phase, tray, hearts, clutch, ready, resultsish, fills });
})()
