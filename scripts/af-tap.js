// af-tap.js — scroll-aware tap helper for the Android frame-audit rig.
// Given a word (WORD placeholder, substituted by the rig), find its LIVE
// chip in the bank (bottom-most scrollable), scroll the bank just enough
// to bring the chip fully inside the frame if it hangs out, and return
// "cx,cy" — the post-scroll center for a real pointer click. Errors:
// NOBANK / NOWORD.
(() => {
  const word = 'WORD_PLACEHOLDER';
  const divs = Array.from(document.querySelectorAll('div'));
  const scrollables = divs.filter((el) => {
    const cs = getComputedStyle(el);
    return /(auto|scroll)/.test(cs.overflowY) && el.getBoundingClientRect().height > 8;
  });
  const bank =
    scrollables.sort(
      (a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y,
    ).pop() || null;
  if (!bank) return 'NOBANK';
  const cells = Array.from(bank.querySelectorAll('div')).filter(
    (el) =>
      el.children.length === 0 &&
      el.textContent.trim() === word &&
      getComputedStyle(el).opacity !== '0',
  );
  const c = cells[cells.length - 1];
  if (!c) return 'NOWORD:' + word;
  const fr = bank.getBoundingClientRect();
  const r = c.getBoundingClientRect();
  if (r.bottom > fr.bottom - 2 || r.top < fr.top + 2) {
    bank.scrollTop += r.bottom - fr.bottom + 14;
  }
  const r2 = c.getBoundingClientRect();
  return Math.round(r2.x + r2.width / 2) + ',' + Math.round(r2.y + r2.height / 2);
})()
