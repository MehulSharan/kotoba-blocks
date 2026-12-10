// af-measure.js — Android frame-audit snapshot (viewport-agnostic, unlike
// sa-measure's y>600 tray filter which assumes 390x844). Captures:
//   - phase label + viewport size + HORIZONTAL overflow flag
//   - the bank frame (bottom-most scrollable div): rect + scroll extents
//   - every word cell inside the bank that renders TEXT (rect + opacity)
//     — the empty-chip guard: a chip whose text failed to render reports
//     nothing, so the rig's word-set comparison against the predicted
//     deal catches it
//   - the hearts row, READY presence, a score glyph
(() => {
  const round = (v) => Math.round(v * 10) / 10;
  const divs = Array.from(document.querySelectorAll('div'));
  const leaf = divs.filter((el) => el.children.length === 0);
  const txt = (el) => el.textContent.trim();
  const phase = leaf
    .map(txt)
    .filter((t) => /^(MEMORIZE|BUILD|ROUND CLEAR|GAME OVER|TIME)/.test(t));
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
        .filter((el) => /^[^\x00-\x7F]{1,10}$/.test(txt(el)))
        .filter((el) => getComputedStyle(el).opacity !== '0')
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            w: txt(el),
            x: round(r.x),
            y: round(r.y),
            b: round(r.bottom),
            wd: round(r.width),
            ht: round(r.height),
          };
        })
    : [];
  const hscroll =
    Math.max(
      document.documentElement.scrollWidth,
      document.body ? document.body.scrollWidth : 0,
    ) > window.innerWidth + 1;
  return JSON.stringify({
    phase,
    vw: window.innerWidth,
    vh: window.innerHeight,
    hscroll,
    frame: fr ? { y: round(fr.y), b: round(fr.bottom), h: round(fr.height) } : null,
    sh: bank ? bank.scrollHeight : null,
    ch: bank ? bank.clientHeight : null,
    words,
    hearts: {
      alive: leaf.filter((el) => /^❤/.test(txt(el))).length,
      dead: leaf.filter((el) => /^🤍/.test(txt(el))).length,
    },
    ready: leaf.some((el) => txt(el) === 'READY'),
    score: leaf.some((el) => /^\d{2,}$/.test(txt(el))),
  });
})()
