// feat-measure.js — one snapshot for the FEATURE screens (tutorial,
// collection, sentence detail, recall). Generic where possible:
//   texts    — every short leaf text + rect (the rig's python asserts
//              and clicks from this)
//   chips    — every word chip (bg #B8F0EA) with rect + text + opacity
//   hint     — the tutorial's glowing guide chip (bg #FFF3D6), if any
//   options  — recall option cards (radius-16 bordered cards holding
//              chips), each with its ordered chip surfaces + grade color
//   storage  — kb-settings / kb-discovery / kb-meta parsed
// Returns compact JSON.
(() => {
  const R = (r) => ({
    x: Math.round(r.x * 10) / 10,
    y: Math.round(r.y * 10) / 10,
    wd: Math.round(r.width * 10) / 10,
    ht: Math.round(r.height * 10) / 10,
  });
  const divs = Array.from(document.querySelectorAll('div, button'));

  // short leaf texts
  const texts = divs
    .filter((el) => el.children.length === 0 && el.textContent.trim().length > 0)
    .slice(0, 260)
    .map((el) => ({ t: el.textContent.trim(), ...R(el.getBoundingClientRect()) }))
    .filter((t) => t.t.length < 90);

  // word chips (the teal tray/study grammar)
  const chips = divs
    .filter((el) => getComputedStyle(el).backgroundColor === 'rgb(184, 240, 234)')
    .map((el) => ({
      w: el.textContent.trim(),
      ...R(el.getBoundingClientRect()),
      o: getComputedStyle(el).opacity,
    }));

  // the tutorial's sun-glow guide chip
  const hint = divs
    .filter((el) => getComputedStyle(el).backgroundColor === 'rgb(255, 243, 214)')
    .map((el) => ({
      w: el.textContent.trim(),
      ...R(el.getBoundingClientRect()),
      o: getComputedStyle(el).opacity,
    }));

  // recall option cards: bordered radius-16 cards that HOLD chips
  const cards = divs.filter((el) => {
    const cs = getComputedStyle(el);
    return (
      cs.borderTopWidth === '2px' &&
      cs.borderTopStyle === 'solid' &&
      cs.borderRadius === '16px' &&
      el.querySelectorAll('div, button').length >= 2 &&
      Array.from(el.children).some(
        (c) =>
          getComputedStyle(c).display !== 'none' &&
          c.textContent.trim().length > 0,
      ) &&
      el.getBoundingClientRect().height > 40 &&
      // exclude chip containers (they carry the teal bg)
      cs.backgroundColor !== 'rgb(184, 240, 234)'
    );
  });
  const options = cards
    // outermost cards only (cards nested inside cards are containers)
    .filter((el, i, arr) => !arr.some((o, j) => j !== i && o.contains(el)))
    .map((el) => {
      const cs = getComputedStyle(el);
      const chipEls = Array.from(
        el.querySelectorAll('div, button'),
      ).filter((c) => getComputedStyle(c).backgroundColor === 'rgb(184, 240, 234)');
      const grade = cs.borderColor.startsWith('rgb(107, 203, 119)')
        ? 'right'
        : cs.borderColor.startsWith('rgb(239, 71, 111)')
          ? 'wrong'
          : 'idle';
      return {
        seq: chipEls.map((c) => c.textContent.trim()),
        grade,
        ...R(el.getBoundingClientRect()),
      };
    });

  const ls = (k) => {
    try {
      return JSON.parse(localStorage.getItem(k) || 'null');
    } catch {
      return null;
    }
  };

  return JSON.stringify({
    url: location.pathname,
    texts,
    chips,
    hint,
    options,
    settings: ls('kb-settings'),
    discovery: ls('kb-discovery'),
    meta: ls('kb-meta'),
  });
})()
