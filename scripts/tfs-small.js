// tfs-small.js — small-viewport probe for the bank-bounding fix (the
// long-round overflow path, forced by a tiny viewport): the bank frame
// (the bottom-most scrollable div) geometry + scroll extent, the tray
// word cells inside it (rects + opacity), the phase label, and the
// save-receipt pill. Sentence-agnostic — tray words are discovered from
// the frame, so any round works.
(() => {
  const divs = Array.from(document.querySelectorAll('div'));
  const scrollables = divs.filter((el) => {
    const cs = getComputedStyle(el);
    return /(auto|scroll)/.test(cs.overflowY) && el.getBoundingClientRect().height > 8;
  });
  // the bank = the bottom-most scrollable (the study overlay, when
  // mounted, lives in the middle above it)
  const bank =
    scrollables.sort(
      (a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y,
    ).pop() || null;
  const fr = bank ? bank.getBoundingClientRect() : null;
  const words = bank
    ? Array.from(bank.querySelectorAll('div'))
        .filter((el) => el.children.length === 0)
        .filter((el) => /^[^\x00-\x7F]{1,8}$/.test(el.textContent.trim()))
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            w: el.textContent.trim(),
            x: Math.round(r.x * 10) / 10,
            y: Math.round(r.y * 10) / 10,
            b: Math.round(r.bottom * 10) / 10,
            wd: Math.round(r.width * 10) / 10,
            ht: Math.round(r.height * 10) / 10,
            o: getComputedStyle(el).opacity,
          };
        })
    : [];
  const leaf = divs.filter((el) => el.children.length === 0);
  const txt = (el) => el.textContent.trim();
  const phase = leaf
    .map(txt)
    .filter((t) => /^(MEMORIZE|BUILD|ROUND CLEAR|GAME OVER|TIME)/.test(t));
  const saved = leaf.some((el) => /saved ·/.test(el.textContent));
  return JSON.stringify({
    phase,
    frame: fr
      ? {
          y: Math.round(fr.y * 10) / 10,
          h: Math.round(fr.height * 10) / 10,
          b: Math.round(fr.bottom * 10) / 10,
        }
      : null,
    sh: bank ? bank.scrollHeight : null,
    ch: bank ? bank.clientHeight : null,
    words,
    saved,
    vh: window.innerHeight,
  });
})()
