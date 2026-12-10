// swc-seed.js — seed the SRS notebook for the sweep-C rig: four notes
// ALL DUE TODAY at boxes 0/1/3/4, so one full session exercises every
// beat: a fresh climb (水 0→1), a demote+requeue+retry (猫 1→0→1), a
// deep climb (学校 3→4), and the mastered payoff (先生 4→5 → 完).
(() => {
  const dk = (d) =>
    d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const today = dk(new Date());
  const mk = (s, r, ro, m, box, sid, st, se, w, rt) => ({
    id: `N5:${s}:${r}`,
    s,
    r,
    ro,
    m,
    sentenceId: sid,
    sentenceText: st,
    sentenceT: se,
    level: 'N5',
    box,
    dueDay: today,
    addedDay: today,
    wrongCount: w,
    rightCount: rt,
  });
  const notes = [
    mk('水', 'みず', 'mizu', 'water', 0, 1, '水を飲みます。', 'I drink water.', 1, 0),
    mk('猫', 'ねこ', 'neko', 'cat', 1, 2, '猫が好きです。', 'I like cats.', 2, 1),
    mk('学校', 'がっこう', 'gakkou', 'school', 3, 3, '学校へ行きます。', 'I go to school.', 3, 2),
    mk('先生', 'せんせい', 'sensei', 'teacher', 4, 4, '先生に聞きます。', 'I ask the teacher.', 4, 3),
  ];
  localStorage.setItem('kb-notes', JSON.stringify({ state: { notes }, version: 0 }));
  return 'seeded ' + notes.length + ' notes due ' + today;
})()
