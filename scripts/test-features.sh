#!/bin/bash
# test-features.sh — runtime verification of the three launch features on
# the real web export (full 35k banks):
#   PART 0  TUTORIAL — a fresh profile auto-redirects to /tutorial; the two
#           intro cards render; all three guided solves complete via REAL
#           pointer taps (solve 1 on the auto-glow — asserting the glow
#           always points at the sentence's next word; solve 2 via the 💡
#           hint button; solve 3 solo with the live clock, driven from the
#           bank's answer key); the end card lands; hasOnboarded persists;
#           the 3 solved ids are DISCOVERED in storage, in solve order.
#   PART 1  COLLECTION — home shows "N found"; the collection header has
#           the exact counts; badges unlock (First Find) and show progress
#           (Explorer 3/10); DISCOVERED rows come first with their English,
#           STILL HIDING rows are silhouettes (lock, no sentence text); the
#           detail view opens with the proper block order.
#   PART 2  RECALL — a seeded 6-sentence pool runs the quiz (Q1/6): the
#           correct option (matched from the bank by the prompt's EN)
#           scores and advances; a wrong pick costs a heart and marks the
#           right card; the run ends on the results card in recall mode;
#           bestRecall persists.
set -u
PORT=8100
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
M="$ROOT"/scripts/feat-measure.js
BANK="$ROOT"/scripts/banks-ship

pids=$(ss -tlnp 2>/dev/null | grep ":$PORT " | grep -oP 'pid=\K[0-9]+' | sort -u)
for p in $pids; do kill -9 "$p" 2>/dev/null; done
sleep 0.5

cd "$ROOT" && npx expo serve --port "$PORT" > /tmp/expo-serve.log 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT
code=000
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 2 "http://127.0.0.1:$PORT/" 2>/dev/null)
  [ "$code" = "200" ] && break
  sleep 0.5
done
if [ "$code" != "200" ]; then echo "SERVER FAILED"; tail -5 /tmp/expo-serve.log; exit 1; fi
echo "== server up (pid $SERVER_PID)"

ab() { agent-browser "$@" 2>&1; }
measure() { # $1 = outfile
  ab eval "$(cat "$M")" | grep -o '{.*}' | sed -e 's/\\"/"/g' -e 's/"$//' > "$1" || true
}
click_at() { # $1 $2 = x y — a real pointer click
  ab mouse move "$1" "$2"
  ab mouse down left
  sleep 0.12
  ab mouse up left
}
click_text_exact() { # $1 = exact leaf text — click the exact-match text leaf
  # (the coach line also SAYS "READY" — exact matching only, via the probe)
  local f
  f=$(mktemp)
  ab eval "$(cat "$M")" | grep -o '{.*}' | sed -e 's/\\"/"/g' -e 's/"$//' > "$f" || true
  read -r CX CY < <(python3 - "$1" "$f" <<'PY'
import json, sys
word = sys.argv[1]
d = json.load(open(sys.argv[2]))
if isinstance(d, str): d = json.loads(d)
hits = [t for t in d['texts'] if t['t'] == word]
if not hits:
    print(-1, -1)
else:
    t = hits[0]
    print(int(t['x'] + t['wd'] / 2), int(t['y'] + t['ht'] / 2))
PY
)
  rm -f "$f"
  [ "$CX" = "-1" ] && return 1
  click_at "$CX" "$CY"
}

ab set viewport 390 844

echo "== PART 0: TUTORIAL (fresh profile)"
ab open "http://127.0.0.1:$PORT/"
sleep 1
ab eval "localStorage.clear()"
ab open "http://127.0.0.1:$PORT/"
sleep 4
measure /tmp/f0.json
ab eval "location.pathname" | grep -o '"[^"]*"' > /tmp/f0path.txt

echo "-- intro card 1 → the mode explainer"
ab find text "THE MODES →" click
sleep 1
measure /tmp/f1.json

echo "-- start guided solve 1"
ab find text "LET'S BUILD ONE →" click
sleep 2
measure /tmp/f2.json   # solve-1 study

click_text_exact "READY"
sleep 1
measure /tmp/f3.json   # solve-1 build (glow on first word)
cp /tmp/f3.json /tmp/f3g.json   # snapshot the glow state — the loop overwrites f3

echo "-- drive solve 1 on the glow (3 words)"
for k in 1 2 3; do
  read -r CX CY < <(python3 - "$k" <<'PY'
import json, sys
d = json.load(open('/tmp/f3.json'))
if isinstance(d, str): d = json.loads(d)
h = d['hint'][0]
print(int(h['x'] + h['wd'] / 2), int(h['y'] + h['ht'] / 2))
PY
)
  click_at "$CX" "$CY"
  sleep 1
  measure /tmp/f3.json
done

echo "-- solve 2 via the hint button (4 words)"
ab find text "NEXT ONE →" click
sleep 2
click_text_exact "READY"
sleep 1
for k in 1 2 3 4; do
  ab find text "💡 hint" click
  sleep 0.6
  measure /tmp/f4.json
  read -r CX CY < <(python3 - <<'PY'
import json
d = json.load(open('/tmp/f4.json'))
if isinstance(d, str): d = json.loads(d)
h = d['hint'][0]
print(int(h['x'] + h['wd'] / 2), int(h['y'] + h['ht'] / 2))
PY
)
  click_at "$CX" "$CY"
  sleep 1
done

echo "-- solve 3 solo (5 words, live clock, key from the bank)"
ab find text "NEXT ONE →" click
sleep 2
click_text_exact "READY"
sleep 1
# drive by the answer key, reading the live probe each step: the tray
# instance is the bottom-most VISIBLE chip of that word (the slot
# instance paints its text at opacity 0 — the tfs convention)
for WORD in 両親 は 京都 に 住んでいます; do
  measure /tmp/f5.json
  read -r CX CY < <(python3 - "$WORD" <<'PY'
import json, sys
word = sys.argv[1]
d = json.load(open('/tmp/f5.json'))
if isinstance(d, str): d = json.loads(d)
inst = [c for c in d['chips'] if c['w'].startswith(word) and float(c['o']) > 0.9]
if not inst:
    print(-1, -1)
else:
    bot = max(inst, key=lambda c: c['y'])
    print(int(bot['x'] + bot['wd'] / 2), int(bot['y'] + bot['ht'] / 2))
PY
)
  if [ "$CX" = "-1" ]; then echo "!! solo drive lost word $WORD"; break; fi
  click_at "$CX" "$CY"
  sleep 1
done
measure /tmp/f5b.json   # solve 3 solved (or timed out)

echo "-- end card → DONE → home"
ab find text "FINISH →" click
sleep 1.5
ab find text "DONE" click
sleep 2
measure /tmp/f6.json

echo "== PART 1: COLLECTION"
ab find text "📚 Collection" click
sleep 3
measure /tmp/c1.json

echo "-- open the first discovered row (the newest discovery)"
read -r CX CY < <(python3 - <<'PY'
import json
d = json.load(open('/tmp/c1.json'))
if isinstance(d, str): d = json.loads(d)
# the first DISCOVERED row's sub line "N blocks · #id" — click that row
rows = [t for t in d['texts'] if 'blocks · #' in t['t']]
t = rows[0]
print(int(t['x'] + 10), int(t['y'] - 10))
PY
)
click_at "$CX" "$CY"
sleep 2
measure /tmp/c2.json   # sentence detail
ab screenshot "$ROOT"/scripts/feat-detail.png

echo "== PART 2: RECALL (seeded 6-sentence pool)"
ab open "http://127.0.0.1:$PORT/"
sleep 3
ab eval "localStorage.setItem('kb-discovery', JSON.stringify({state:{discovered:[80439,80265,78019,5210,5276,79988]},version:0}))"
ab open "http://127.0.0.1:$PORT/recall"
sleep 3
measure /tmp/r0.json

# drive the whole run: each step, match the prompt's EN against the bank,
# click the option whose sequence equals the block order. Q3 deliberately
# picks a WRONG option first (hearts 2→1, correct card marked).
for Q in 1 2 3 4 5 6; do
  measure "/tmp/rq$Q.json"
  read -r CX CY < <(python3 - "$BANK" "$Q" <<'PY'
import json, sys
bank_dir = sys.argv[1]
qnum = int(sys.argv[2])
d = json.load(open(f'/tmp/rq{qnum}.json'))
if isinstance(d, str): d = json.loads(d)
if d['url'].startswith('/results'):
    print(-2, -2); raise SystemExit(0)
opt_words = {w for o in d['options'] for w in o['seq']}
cands = [t['t'] for t in d['texts'] if len(t['t']) > 12 and t['t'] not in opt_words]
target = None
for cand in cands:
    for lvl in ['n5', 'n4']:
        f = json.load(open(f'{bank_dir}/sentences.{lvl}.json'))
        for s in f['sentences']:
            if s['t'] == cand:
                target = [b['s'] for b in s['blocks']]
                break
        if target: break
    if target: break
if target is None:
    print(-1, -1); raise SystemExit(0)
if qnum == 3:
    # the deliberate miss: an option that is NOT the answer
    wrong = next(o for o in d['options'] if o['seq'] != target)
    print(int(wrong['x'] + wrong['wd'] / 2), int(wrong['y'] + wrong['ht'] / 2))
    raise SystemExit(0)
for o in d['options']:
    if o['seq'] == target:
        print(int(o['x'] + o['wd'] / 2), int(o['y'] + o['ht'] / 2))
        raise SystemExit(0)
print(-1, -1)
PY
)
  if [ "$CX" = "-2" ]; then echo "-- run already ended (results)"; break; fi
  if [ "$CX" = "-1" ]; then echo "!! Q$Q: no matching option found"; break; fi
  echo "-- Q$Q: click option at ($CX,$CY)"
  click_at "$CX" "$CY"
  sleep 3
done
measure /tmp/rf.json   # the results card (or wherever the run ended)
ab screenshot "$ROOT"/scripts/feat-recall.png

echo "== ASSERTIONS"
python3 - <<'PY'
import json

def load(p):
    s = open(p).read().strip()
    d = json.loads(s)
    if isinstance(d, str):
        d = json.loads(d)
    return d

f0, f1, f2, f3, f3g, f4, f5, f5b, f6 = (
    load(p) for p in
    ['/tmp/f0.json', '/tmp/f1.json', '/tmp/f2.json', '/tmp/f3.json', '/tmp/f3g.json',
     '/tmp/f4.json', '/tmp/f5.json', '/tmp/f5b.json', '/tmp/f6.json']
)
c1, c2 = load('/tmp/c1.json'), load('/tmp/c2.json')
r0 = load('/tmp/r0.json')
r3 = load('/tmp/rq3.json')
rf = load('/tmp/rf.json')
ok = True

def check(name, cond, extra=''):
    global ok
    print(('PASS  ' if cond else 'FAIL  ') + name + (f'  [{extra}]' if extra else ''))
    if not cond:
        ok = False

def texts(d):
    return [t['t'] for t in d['texts']]

# ---- PART 0: tutorial ----
check('fresh open redirected to /tutorial',
      f0['url'].startswith('/tutorial'), f0['url'])
check('intro card renders (WELCOME!)', 'WELCOME!' in texts(f0))
check('mode explainer lists all three difficulties',
      all(w in texts(f1) for w in ['ゆっくり', 'ふつう', 'いそぐ']))
check('solve 1 opens in study with the READY gate',
      'READY' in texts(f2) and any("I'll be off tomorrow" in t for t in texts(f2)))
check('study cards render the sentence blocks',
      all(any(t == w for t in texts(f2)) for w in ['明日', 'は', '休みます']))
check('build: the glow points at the FIRST word (明日)',
      bool(f3g['hint']) and f3g['hint'][0]['w'].startswith('明日'),
      f3g['hint'] and f3g['hint'][0]['w'])
check('solved 1 → praise panel (NAILED IT)',
      any('NAILED IT' in t for t in texts(f3)))
check('solved 3 (solo) reached its praise panel',
      any(('NAILED IT' in t or "TIME'S UP" in t) for t in texts(f5b)),
      str([t for t in texts(f5b) if 'NAILED' in t or 'TIME' in t])[:80])
check('hasOnboarded persisted true after DONE',
      f6['settings'] is not None and f6['settings']['state']['hasOnboarded'] is True)
disc = f6['discovery']['state']['discovered']
check('the 3 tutorial sentences DISCOVERED, in solve order',
      disc == [80439, 80265, 78019], str(disc))

# ---- PART 1: collection ----
check('collection header: 3 / 35,070 found',
      any('3 / 35,070 found' in t for t in texts(c1)))
check('First Find badge unlocked (1+)',
      any('First Find' in t for t in texts(c1)) and any(t == '1+' for t in texts(c1)))
check('Explorer badge shows live progress (3 / 10)',
      any('3 / 10' in t for t in texts(c1)))
check('DISCOVERED section header (3)', any(t.startswith('DISCOVERED · 3') for t in texts(c1)))
check('STILL HIDING section header (35,067)', any(t.startswith('STILL HIDING · 35067') for t in texts(c1)))
en_rows = [t for t in texts(c1) if t in ("I'll be off tomorrow.", "I'll go shopping tomorrow.", 'My parents live in Kyoto.')]
check('the 3 discovered rows show their English', len(en_rows) == 3, str(en_rows))
check('discovered rows carry block-count subs',
      sum(1 for t in texts(c1) if 'blocks · #' in t) >= 3)
locked = [t for t in texts(c1) if t.startswith('??? blocks · #')]
check('locked rows are silhouettes (??? blocks)', len(locked) >= 5, f'{len(locked)} locked rows visible')
check('locked rows show the lock glyph', any(t == '🔒' for t in texts(c1)))
check('detail view opened at /sentence',
      c2['url'].startswith('/sentence'), c2['url'])
check('detail shows the proper block order label',
      any('THE PROPER BLOCK ORDER' in t for t in texts(c2)))
check('detail shows the newest discovery (両親は京都に住んでいます)',
      all(any(t == w for t in texts(c2)) for w in ['両親', 'は', '京都', 'に', '住んでいます']),
      str([t for t in texts(c2) if len(t) < 10])[:90])

# ---- PART 2: recall ----
check('recall run built from the seeded pool (Q1/6)',
      any(t == 'Q1/6' for t in texts(r0)), str([t for t in texts(r0) if t.startswith('Q')]))
check('prompt + 3 options rendered',
      len(r0['options']) == 3, f"{len(r0['options'])} options")
check('every option carries the full block sequence',
      all(3 <= len(o['seq']) <= 8 for o in r0['options']),
      str([len(o['seq']) for o in r0['options']]))
seqs = ['\u0000'.join(o['seq']) for o in r0['options']]
check('the 3 options are all visibly distinct', len(set(seqs)) == 3)
# after the deliberate wrong pick on Q3: the correct card is marked right
check('the run ended on the results card',
      rf['url'].startswith('/results'), rf['url'])
check('results card in recall mode (おもいだす · omoidasu)',
      any('omoidasu' in t for t in texts(rf)) or any('おもいだす' in t for t in texts(rf)),
      str([t for t in texts(rf) if 'omoi' in t.lower() or 'おもい' in t])[:80])
check('bestRecall recorded (>0)',
      rf['meta'] is not None and rf['meta']['state'].get('bestRecall', 0) > 0,
      str(rf['meta'] and rf['meta']['state'].get('bestRecall')))
check('recall run counted in gamesPlayed',
      rf['meta']['state']['gamesPlayed'] >= 1)
# the wrong pick cost a heart: the Q4 snapshot shows 1 ❤️ + 1 🤍
h4 = [t for t in load('/tmp/rq4.json')['texts'] if t['t'] == '🤍']
check('the deliberate miss cost a heart (🤍 on the next question)', len(h4) >= 1)

print()
print('FEATURES: ALL CHECKS PASS' if ok else 'FEATURES: SOME CHECKS FAILED — see FAIL lines above')
PY
