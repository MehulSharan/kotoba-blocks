// swc-measure.js — sweep-C (SRS grading feel + box climb) probes:
//   texts  — leaf texts (summary lines, notes labels, buttons)
//   srs    — window.__srs {i, queueLen, s, box, revealed, beat, finished}
//   log    — window.__srsLog — every reveal/grade with the exact sound
//            params fired (the behavioral rig's ground truth)
//   stamp  — the 完 hanko DOM probe (danger red, ~46px, 8deg tilt — the
//            results-screen stamp recipe, at review scale)
//   track  — the box ladder on the review screen: the five bordered
//            squares with fill/border colors (teal climb, green payout)
//   ladder — the NOTES list: per-word square counts (teal/green/off) +
//            the due label — proves the store math end-to-end
//   stats  — the notes stats row [saved, due now, mastered]
(() => {
  const leaf = Array.from(document.querySelectorAll('div,span')).filter(
    (el) => el.children.length === 0
  );
  const texts = leaf.map((el) => el.textContent.trim()).filter(Boolean);

  const stamps = Array.from(document.querySelectorAll('div'))
    .filter((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return cs.backgroundColor === 'rgb(239, 71, 111)' && r.width > 36 && r.width < 56 && r.height > 36;
    })
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { t: el.textContent.trim(), x: Math.round(r.x), y: Math.round(r.y), tr: getComputedStyle(el).transform };
    });

  // review box track: 16px squares with 2px borders
  const track = Array.from(document.querySelectorAll('div'))
    .filter((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return Math.round(r.width) === 16 && Math.round(r.height) === 16 && cs.borderWidth === '2px' && cs.borderStyle === 'solid';
    })
    .map((el) => {
      const cs = getComputedStyle(el);
      const kids = Array.from(el.children);
      const filled = kids.some((k) => {
        const kcs = getComputedStyle(k);
        return kcs.backgroundColor !== 'rgba(0, 0, 0, 0)';
      });
      return { border: cs.borderColor, filled };
    });

  // notes list ladders: for each known word, walk up to its white note
  // card row, count 10px squares by color, and read the due label
  const WORDS = ['水', '猫', '学校', '先生'];
  const ladder = {};
  for (const w of WORDS) {
    const el = leaf.find((l) => l.textContent.trim() === w);
    if (!el) {
      ladder[w] = null;
      continue;
    }
    let row = el;
    while (row && row !== document.body) {
      const cs = getComputedStyle(row);
      const r = row.getBoundingClientRect();
      if (cs.backgroundColor === 'rgb(255, 255, 255)' && r.width > 280 && r.width < 400) break;
      row = row.parentElement;
    }
    if (!row || row === document.body) {
      ladder[w] = null;
      continue;
    }
    const sq = { teal: 0, green: 0, off: 0, label: null };
    for (const k of Array.from(row.querySelectorAll('div'))) {
      const r = k.getBoundingClientRect();
      if (Math.round(r.width) !== 10 || Math.round(r.height) !== 10) continue;
      const bg = getComputedStyle(k).backgroundColor;
      if (bg === 'rgb(58, 175, 167)') sq.teal += 1;
      else if (bg === 'rgb(83, 167, 94)') sq.green += 1;
      else if (bg === 'rgb(217, 212, 204)') sq.off += 1;
    }
    const rowTexts = Array.from(row.querySelectorAll('div,span'))
      .filter((n) => n.children.length === 0)
      .map((n) => n.textContent.trim());
    sq.label = rowTexts.find((t) => /due now|tomorrow|in \d+d|完 mastered/.test(t)) || null;
    ladder[w] = sq;
  }

  // stats row: [saved, due now, mastered] numbers
  let stats = null;
  const savedLeaf = leaf.find((l) => l.textContent.trim() === 'saved');
  if (savedLeaf) {
    let el = savedLeaf;
    while (el && el !== document.body) {
      const cs = getComputedStyle(el);
      if (cs.flexDirection === 'row' && el.getBoundingClientRect().width > 280 && el.children.length >= 3) break;
      el = el.parentElement;
    }
    if (el && el !== document.body) {
      const nums = Array.from(el.querySelectorAll('div,span'))
        .filter((n) => n.children.length === 0)
        .map((n) => n.textContent.trim());
      stats = nums;
    }
  }

  return JSON.stringify({
    texts,
    srs: window.__srs || null,
    log: window.__srsLog || null,
    stamp: stamps,
    track,
    ladder,
    stats,
  });
})()
