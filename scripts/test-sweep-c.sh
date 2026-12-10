#!/bin/bash
# test-sweep-c.sh — behavioral verification of the SRS grading feel +
# box-climb (sweep C). Seeds four notes due TODAY at boxes 0/1/3/4 and
# drives a full flashcard session through the real UI:
#   GUARD   — the grade buttons are INERT before reveal (no accidental
#             grades, no phantom log entries)
#   BEAT    — every grade writes the store instantly and fires exactly
#             one voice: reveal=flip, GOT IT=tick (pitch = the session
#             combo ladder), MISSED IT=fill (the soft re-file thud),
#             mastered=perfect — all proven via window.__srsLog
#   CLIMB   — 水 0→1, 学校 3→4, 先生 4→5 (MASTERED: the 完 hanko lands
#             on a HELD card mid-beat — sampled live at ~280ms — then
#             the box track reads 5 green squares), 猫 1→0 (re-queued,
#             track drains) → retry 0→1
#   SUMMARY — 3/4 first try, 1 took another pass, 3 climbed a box,
#             完 × 1 mastered — back in 15 days
#   NOTES   — the list ladders mirror the store (1/1/4 teal, 5 green +
#             完 mastered), stats 4 saved / 0 due / 1 mastered, and the
#             FLASHCARDS button reads ALL CAUGHT UP (nothing left due —
#             the schedule math end-to-end)
set -u
PORT=8105
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
M="$ROOT"/scripts/swc-measure.js
SEED="$ROOT"/scripts/swc-seed.js
V=/tmp/swc-verdict.txt

pids=$(ss -tlnp 2>/dev/null | grep ":$PORT " | grep -oP 'pid=\K[0-9]+' | sort -u)
for p in $pids; do kill -9 "$p" 2>/dev/null; done
sleep 0.5

# Rebuild the web export FIRST: `expo serve` happily serves the LAST
# export if dist/ exists — a stale dist silently masks source changes
# (the Task-23 lesson, recorded twice now). Every run proves the code
# it claims to test.
echo "== rebuilding web export (fresh dist)"
cd "$ROOT" && rm -rf dist && CI=1 npx expo export --platform web > /tmp/swc-export.log 2>&1 || { echo "EXPORT FAILED"; tail -5 /tmp/swc-export.log; exit 1; }

cd "$ROOT" && npx expo serve --port "$PORT" > /tmp/expo-serve-swc.log 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT
code=000
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 2 "http://127.0.0.1:$PORT/" 2>/dev/null)
  [ "$code" = "200" ] && break
  sleep 0.5
done
if [ "$code" != "200" ]; then echo "SERVER FAILED"; tail -5 /tmp/expo-serve-swc.log; exit 1; fi
echo "== server up (pid $SERVER_PID)"

ab() { agent-browser "$@" 2>&1; }
: > "$V"
note() { echo "$1" >> "$V"; echo "$1"; }

measure() { # $1 = outfile
  ab eval "$(cat "$M")" | grep -o '{.*}' | sed -e 's/\\"/"/g' -e 's/"$//' > "$1" || true
  echo "--- $1:"; cat "$1"; echo
}
quiet_measure() {
  ab eval "$(cat "$M")" | grep -o '{.*}' | sed -e 's/\\"/"/g' -e 's/"$//' > "$1" || true
}

srs_state() {
  ab eval "JSON.stringify(window.__srs)" 2>/dev/null | grep -o '{.*}' | sed -e 's/\\"/"/g' | python3 -c "
import json,sys
raw = sys.stdin.read().strip()
try:
    d = json.loads(raw)
    if isinstance(d, str): d = json.loads(d)
    print('%s|%s|%s|%s' % (d.get('s'), d.get('finished'), d.get('i'), d.get('queueLen')))
except Exception:
    print('FAIL|FAIL|FAIL|FAIL')
"
}

ab set viewport 390 844
ab open "http://127.0.0.1:$PORT/"
sleep 4
ab console --clear

echo "== seed: returning user + 4 notes due today (boxes 0/1/3/4)"
ab eval "localStorage.setItem('kb-settings', JSON.stringify({state:{sound:true,haptics:true,romajiSubtext:true,hasOnboarded:true},version:0}))"
ab eval "$(cat "$SEED")"

echo "== open /review — session auto-starts on the due queue"
ab open "http://127.0.0.1:$PORT/review"
sleep 4

rm -f /tmp/swc-review-taken
neko_seen=0
guard_done=0
for step in $(seq 1 12); do
  STATE=$(srs_state)
  IFS='|' read -r S FIN IX QLEN <<< "$(echo "$STATE" | tr -d '\r')"
  echo "-- step $step: card='$S' finished=$FIN i=$IX queue=$QLEN"
  if [ "$FIN" = "True" ] || [ "$FIN" = "true" ]; then break; fi
  if [ "$S" = "FAIL" ] || [ -z "$S" ] || [ "$S" = "None" ]; then
    echo "   (no card yet — waiting out hydration)"
    sleep 1
    continue
  fi

  # The very first card: grade buttons must be INERT before reveal.
  if [ "$guard_done" = "0" ]; then
    guard_done=1
    echo "   guard: clicking GOT IT before reveal (must do nothing)"
    ab find text "GOT IT" click
    sleep 0.4
    quiet_measure /tmp/swc-guard.json
  fi

  DIR="GOT IT"
  if [ "$S" = "猫" ] && [ "$neko_seen" = "0" ]; then
    DIR="MISSED IT"
    neko_seen=1
    echo "   plan: 猫 first pass → MISSED IT (re-queue, drain)"
  fi

  ab find text "tap to reveal" click
  if [ ! -f /tmp/swc-review-taken ]; then
    touch /tmp/swc-review-taken
    sleep 0.45
    ab screenshot "$ROOT"/scripts/swc-review.png
  else
    sleep 0.4
  fi

  echo "   grade: $DIR"
  ab find text "$DIR" click
  if [ "$S" = "先生" ]; then
    # sample mid-hold: the stamp has landed, the card has NOT launched
    sleep 0.28
    quiet_measure /tmp/swc-mastered-beat.json
    ab screenshot "$ROOT"/scripts/swc-mastered.png
    sleep 0.75
  else
    sleep 0.8
  fi
done

echo "== session summary"
sleep 1
measure /tmp/swc-summary.json
ab screenshot "$ROOT"/scripts/swc-summary.png

echo "== notes list — the ladders must mirror the store"
ab open "http://127.0.0.1:$PORT/notes"
sleep 2.5
measure /tmp/swc-notes.json
ab screenshot "$ROOT"/scripts/swc-notes.png

echo "== console buffer"
ab console | tee /tmp/swc-console.txt

echo "== ASSERTIONS"
python3 - "$V" <<'PY'
import json, sys

def load(p):
    s = open(p).read().strip()
    d = json.loads(s)
    if isinstance(d, str):
        d = json.loads(d)
    return d

verdict = sys.argv[1]
ok = True

def check(name, cond, extra=''):
    global ok
    line = ('PASS  ' if cond else 'FAIL  ') + name + (f'  [{extra}]' if extra else '')
    print(line)
    with open(verdict, 'a') as f:
        f.write(line + '\n')
    if not cond:
        ok = False

guard = load('/tmp/swc-guard.json')
beat_m = load('/tmp/swc-mastered-beat.json')
summ = load('/tmp/swc-summary.json')
notes = load('/tmp/swc-notes.json')

# ---- guard: grade buttons inert before reveal
g = (guard.get('srs') or {})
check('guard: pre-reveal GOT IT click did not advance (i still 0)', g.get('i') == 0,
      f"i={g.get('i')} s={g.get('s')}")
check('guard: card still unrevealed', g.get('revealed') is False)
check('guard: log empty before the first reveal', not guard.get('log'))

# ---- the session log: one entry per reveal/grade, exact voices
log = summ.get('log') or []
grades = [e for e in log if e.get('t') == 'grade']
reveals = [e for e in log if e.get('t') == 'reveal']
check('log: 5 reveals (4 cards + the 猫 retry)', len(reveals) == 5, str(len(reveals)))
check('log: 5 grades (4 first passes + 1 retry)', len(grades) == 5, str(len(grades)))

def one(s, first=None):
    ms = [e for e in grades if e.get('s') == s]
    if first is True: ms = [e for e in ms if e.get('first')]
    if first is False: ms = [e for e in ms if not e.get('first')]
    return ms[0] if ms else None

mizu, gakkou, sensei = one('水'), one('学校'), one('先生')
neko1, neko2 = one('猫', True), one('猫', False)

check('水: got 0→1, tick, first-try',
      mizu and mizu['dir'] == 'got' and mizu['from'] == 0 and mizu['to'] == 1
      and mizu['sound'] == 'tick' and mizu['first'] is True, str(mizu))
check('猫 first: missed 1→0, fill (the re-file voice)',
      neko1 and neko1['dir'] == 'missed' and neko1['from'] == 1 and neko1['to'] == 0
      and neko1['sound'] == 'fill' and neko1['first'] is True, str(neko1))
check('猫 retry: got 0→1, tick, NOT first (no score inflation)',
      neko2 and neko2['dir'] == 'got' and neko2['from'] == 0 and neko2['to'] == 1
      and neko2['sound'] == 'tick' and neko2['first'] is False, str(neko2))
check('学校: got 3→4, tick',
      gakkou and gakkou['dir'] == 'got' and gakkou['from'] == 3 and gakkou['to'] == 4
      and gakkou['sound'] == 'tick', str(gakkou))
check('先生: got 4→5, perfect + 完 stamp',
      sensei and sensei['dir'] == 'got' and sensei['from'] == 4 and sensei['to'] == 5
      and sensei['sound'] == 'perfect' and sensei['stamp'] is True, str(sensei))
check('fill fires at rate 0.92 (slow, soft re-file)',
      neko1 and abs(neko1['rate'] - 0.92) < 1e-9, str(neko1 and neko1['rate']))
for e in grades:
    if e['sound'] == 'tick':
        exp = min(1.5, 1 + e['combo'] * 0.05)
        check(f"tick pitch ladder {e['s']} combo={e['combo']}: rate {e['rate']} == {exp}",
              abs(e['rate'] - exp) < 1e-9)

# ---- the mastered beat, sampled live at ~280ms (hold: 380ms)
bm = (beat_m.get('srs') or {})
bb = (bm.get('beat') or {})
check('mastered beat: sampled mid-HOLD (mastered, not launching)',
      bb.get('mastered') is True and bb.get('launching') is False, str(bb))
st = (beat_m.get('stamp') or [None])[0]
check('完 hanko on screen during the hold, rotated 8°',
      st is not None and st.get('t') == '完' and '0.139' in (st.get('tr') or ''), str(st))
trk = beat_m.get('track') or []
check('box track at mastered: 5 squares, all filled + green borders',
      len(trk) == 5 and all(t['filled'] for t in trk)
      and all(t['border'] == 'rgb(83, 167, 94)' for t in trk), str(trk))

# ---- session summary
h = ' | '.join(summ['texts'])
check('summary: Session done!', 'Session done!' in h)
check('summary: 3/4 right on the first try', '3/4' in summ['texts'] and 'right on the first try' in h)
check('summary: 1 took another pass', '1 took another pass' in h)
check('summary: 3 climbed a box', '📈 3 climbed a box' in h)
check('summary: 完 × 1 mastered — back in 15 days', '完 × 1 mastered — back in 15 days' in h)

# ---- notes list: ladders mirror the store math
lad = notes.get('ladder') or {}
check('水 ladder: 1 teal / 4 off, due tomorrow',
      lad.get('水') and lad['水']['teal'] == 1 and lad['水']['off'] == 4 and lad['水']['label'] == 'tomorrow', str(lad.get('水')))
check('猫 ladder: 1 teal (1→0→1), due tomorrow',
      lad.get('猫') and lad['猫']['teal'] == 1 and lad['猫']['off'] == 4 and lad['猫']['label'] == 'tomorrow', str(lad.get('猫')))
check('学校 ladder: 4 teal, back in 7d',
      lad.get('学校') and lad['学校']['teal'] == 4 and lad['学校']['off'] == 1 and lad['学校']['label'] == 'in 7d', str(lad.get('学校')))
check('先生 ladder: 5 GREEN, 完 mastered',
      lad.get('先生') and lad['先生']['green'] == 5 and lad['先生']['label'] == '完 mastered', str(lad.get('先生')))
check('no ladder left due now (full session drained the queue)',
      all(lad[w]['label'] != 'due now' for w in lad if lad[w]))
check('stats row: 4 saved / 0 due now / 1 mastered',
      notes.get('stats') == ['4', 'saved', '0', 'due now', '1', 'mastered'], str(notes.get('stats')))
hn = ' | '.join(notes['texts'])
check('FLASHCARDS button: ALL CAUGHT UP (nothing due today)', '✓ ALL CAUGHT UP' in hn)

print()
print('ALL CHECKS PASS' if ok else 'SOME CHECKS FAILED — see FAIL lines above')
sys.exit(0 if ok else 1)
PY
RESULT=$?

# ---- static hygiene (pre-Sweep-D hotfix guards) --------------------------
# 1. No Reanimated hook may be handed a `dependencies` array — native
#    ignores it and WARNs once per session ("Dependencies should only be
#    used on the web..."); the web rigs can't catch a native-only warning,
#    so the source is scanned directly (27 files, 6 hook signatures).
node "$ROOT"/scripts/check-reanimated-deps.js || exit 1
# 2. The audio mode must stay mixWithOthers — game SFX must never grab
#    Android audio focus and duck/pause the player's own music.
if grep -q "interruptionMode: 'mixWithOthers'" "$ROOT/src/utils/sound.ts"; then
  echo "sound.ts: mixWithOthers armed — the player's music never ducks"
else
  echo "FAIL: sound.ts lost interruptionMode: 'mixWithOthers'"
  exit 1
fi

echo
echo "== VERDICT"
cat "$V"
if grep -q "^FAIL" "$V"; then
  echo "SWEEP-C BEHAVIORAL TEST: SOME CHECKS FAILED"
  exit 1
fi
if grep -qE "TypeError|ReferenceError|may be overwritten" /tmp/swc-console.txt; then
  echo "SWEEP-C BEHAVIORAL TEST: CONSOLE ERRORS/REANIMATED WARNINGS FOUND"
  grep -E "TypeError|ReferenceError|may be overwritten" /tmp/swc-console.txt
  exit 1
fi
echo "SWEEP-C BEHAVIORAL TEST: ALL CHECKS PASS"
exit $RESULT
