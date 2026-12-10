// sb-measure.js — sweep-B snapshot: every leaf text on screen (chips,
// nudges, card lines, stamps, buttons — text presence is the contract
// here) plus a shape signature of the first SVG (the mascot): counts of
// circle/rect/path/ellipse elements. The blink swaps eye circles for
// shut-line paths, so the signature CHANGES when the eyes close — the
// rig pairs this with an in-page MutationObserver for a deterministic
// alive-check (the bob/sway are transform-only and invisible to both
// probes, on purpose: only the blink mutates the tree).
(() => {
  const leaf = Array.from(document.querySelectorAll('div,span')).filter(
    (el) => el.children.length === 0
  );
  const texts = leaf.map((el) => el.textContent.trim()).filter(Boolean);
  const svg = document.querySelector('svg');
  let svgShape = null;
  if (svg) {
    const html = svg.innerHTML;
    svgShape =
      'c' + (html.match(/<circle/g) || []).length +
      'r' + (html.match(/<rect/g) || []).length +
      'p' + (html.match(/<path/g) || []).length +
      'e' + (html.match(/<ellipse/g) || []).length;
  }
  // The hanko stamp: the only ~52px danger-red (#EF476F) box on results —
  // capture its letter, rect and computed transform (rotation = matrix,
  // sin(8°) ≈ 0.139, not 'none').
  const stamps = Array.from(document.querySelectorAll('div'))
    .filter((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return cs.backgroundColor === 'rgb(239, 71, 111)' && r.width > 40 && r.width < 62 && r.height > 40;
    })
    .map((el) => {
      const r = el.getBoundingClientRect();
      return {
        t: el.textContent.trim(),
        x: Math.round(r.x),
        y: Math.round(r.y),
        w: Math.round(r.width),
        h: Math.round(r.height),
        tr: getComputedStyle(el).transform,
      };
    });
  return JSON.stringify({ texts, svgShape, stamps });
})()
