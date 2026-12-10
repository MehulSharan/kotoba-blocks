// sc-measure.js — share-card snapshot. Five probes:
//   texts     — leaf texts (buttons + card lines)
//   stamps    — the sweep-B hanko probe, unchanged (the share must not
//               have moved the card: same letter, same rotation, same pin)
//   card/shot — the card (3px solid ink border) and its PARENT (the
//               ViewShot box = the capture region). They must coincide to
//               the pixel — the PNG is the card, edge to edge.
//   fold      — every action button's bottom edge: the whole lobby must
//               fit 390x844 (the Task-22 fold rule; a new row was added)
//   share/png — window.__share {format, text, dataLen} + window.__shareUri
//               decoded SYNC via the PNG IHDR header (atob + fixed
//               big-endian offsets: width @16..19, height @20..23) —
//               proving the capture is a real, correctly-sized PNG without
//               an async Image round-trip the eval channel can't await.
(() => {
  const leaf = Array.from(document.querySelectorAll('div,span')).filter(
    (el) => el.children.length === 0
  );
  const texts = leaf.map((el) => el.textContent.trim()).filter(Boolean);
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
  let card = null;
  let shot = null;
  for (const el of document.querySelectorAll('div')) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (
      cs.borderTopWidth === '3px' &&
      cs.borderTopStyle === 'solid' &&
      cs.borderTopColor === 'rgb(59, 58, 68)' &&
      r.width > 300 &&
      r.width < 360
    ) {
      card = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      const pw = el.parentElement.getBoundingClientRect();
      shot = { x: Math.round(pw.x), y: Math.round(pw.y), w: Math.round(pw.width), h: Math.round(pw.height) };
      break;
    }
  }
  const buttons = ['PLAY AGAIN', 'Change mode', '📓 Notes', '📤 Share', 'Home']
    .map((t) => {
      const el = leaf.find((l) => l.textContent.trim() === t);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { t, y: Math.round(r.y), bottom: Math.round(r.bottom) };
    })
    .filter(Boolean);
  const fold = {
    maxBottom: buttons.length ? Math.max(...buttons.map((b) => b.bottom)) : null,
    buttons,
  };
  const share = window.__share || null;
  const uri = window.__shareUri || '';
  let png = null;
  if (uri.indexOf('data:image/png;base64,') === 0) {
    const b = atob(uri.slice(uri.indexOf(',') + 1));
    const be = (i) =>
      ((b.charCodeAt(i) << 24) | (b.charCodeAt(i + 1) << 16) | (b.charCodeAt(i + 2) << 8) | b.charCodeAt(i + 3)) >>> 0;
    png = { magic: b.slice(1, 4) === 'PNG', w: be(16), h: be(20), bytes: b.length };
  }
  return JSON.stringify({ texts, stamps, card, shot, fold, share, png });
})()
