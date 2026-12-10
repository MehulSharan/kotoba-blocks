#!/bin/bash
# test-fixed-stage.sh — runtime pixel-verification of the fixed-stage build
# layout (phase 3, iteration 5 + uniform-tile follow-up + READY gate). Serves
# the web export, drives one full round with REAL pointer events (Playwright
# mouse), and asserts:
#   0. THE READY GATE — study is untimed; a tray tap during study is INERT
#      (phase holds, chip stays live); READY is present in study, gone in
#      build; the flip happens on the button press
#   1. tray cells never move — not across the READY flip, not when a
#      sibling is spent, not under the payout overlay
#   2. slot skeleton cells never move while filling (uniform tiles keep
#      their width when the word materializes)
#   3. visibility flips are styling-only (opacity), payout renders,
#      combo lane appears without shifting anything
#   6. zero-leak skeleton: every slot outline is the SAME width (the
#      uniform tile — no word-length hints per position)
set -u
PORT=8100
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
M="$ROOT"/scripts/tfs-measure.js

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
  # eval prints the returned string JSON-encoded: strip the outer quotes
  # and unescape, keeping only the {...} payload
  ab eval "$(cat "$M")" | grep -o '{.*}' | sed -e 's/\\"/"/g' -e 's/"$//' > "$1" || true
  echo "--- $1:"; cat "$1"; echo
}

click_bottom_word() { # $1 = word → real pointer click on bottom-most (tray) instance
  local cx cy
  read -r cx cy < <(python3 - "$1" /tmp/last.json <<'PY'
import json, sys
word = sys.argv[1]
data = json.load(open(sys.argv[2]))
inst = [c for c in data['cells'] if c['w'] == word]
bot = max(inst, key=lambda c: c['y'])
print(int(bot['x'] + bot['wd'] / 2), int(bot['y'] + bot['ht'] / 2))
PY
)
  echo "== click $1 at ($cx,$cy)"
  ab mouse move "$cx" "$cy"
  ab mouse down left
  sleep 0.12
  ab mouse up left
}

ab set viewport 390 844
ab open "http://127.0.0.1:$PORT/"
sleep 4
ab console --clear

echo "== seed returning-user settings (skip the first-run coach)"
# kb-settings with hasOnboarded:true — the onboarding curtain gates the first
# deal on this flag, so the rig plays as a returning user. sound stays ON:
# the headless browser can't actually play audio, which exercises the
# try/catch crash guard on every event.
ab eval "localStorage.setItem('kb-settings', JSON.stringify({state:{sound:true,haptics:true,romajiSubtext:true,hasOnboarded:true},version:0}))"
ab open "http://127.0.0.1:$PORT/"
sleep 4

echo "== pin the run seed + post the predicted deal (dataset-agnostic)"
# The bank is no longer deterministic-by-accident (Sweep D gave N5 real
# 3-blockers), so the rig pins the seed via the app's test hook and posts
# the predicted round-1 deal (scripts/sd-deal.js replicates the engine
# exactly). The game screen reads __KB_RUN_SEED when it mounts; the
# assertion section also verifies the dealt words match the prediction.
SEED=20260101
ab eval "window.__KB_RUN_SEED = $SEED"
DEAL=$(node "$ROOT"/scripts/sd-deal.js --json $SEED easy 2)
D1=$(echo "$DEAL" | python3 -c "import json,sys; print(json.dumps(json.load(sys.stdin)['deals'][0]))")
echo "$D1" | python3 -c "import json,sys; d=json.load(sys.stdin); print('== predicted round 1:', d['text'], '·', ' | '.join(d['words']))"
ab eval "window.__KB_DEAL = $D1"
readarray -t W < <(echo "$DEAL" | python3 -c "import json,sys; [print(w) for w in json.load(sys.stdin)['deals'][0]['words']]")
W1="${W[0]}"; W2="${W[1]}"; W3="${W[2]}"
echo "== round-1 key: $W1 / $W2 / $W3"

echo "== navigate: PLAY → ゆっくり"
ab find text "PLAY" click
sleep 1.2
ab find text "ゆっくり" click
sleep 2.5

echo "== M1 (study, deal landed — gate armed)"
measure /tmp/m1.json
cp /tmp/m1.json /tmp/last.json
ab screenshot "$ROOT"/scripts/tfs-study.png

echo "== inert-tap probe: a tray word during study must do NOTHING"
click_bottom_word "$W1"
sleep 0.8

echo "== M2 (still study — the gate holds)"
measure /tmp/m2.json
cp /tmp/m2.json /tmp/last.json

echo "== press READY (the study→build flip)"
ab find text "READY" click
sleep 0.9

echo "== M3 (build, zero taps — the flip)"
measure /tmp/m3.json
cp /tmp/m3.json /tmp/last.json

click_bottom_word "$W1"
sleep 0.8

echo "== M4 (build, after first tap)"
measure /tmp/m4.json
cp /tmp/m4.json /tmp/last.json
ab screenshot "$ROOT"/scripts/tfs-build.png

click_bottom_word "$W2"
sleep 0.8

echo "== M5 (build, after second tap)"
measure /tmp/m5.json
cp /tmp/m5.json /tmp/last.json

click_bottom_word "$W3"
sleep 1.4

echo "== M6 (payout)"
measure /tmp/m6.json
cp /tmp/m6.json /tmp/last.json
ab screenshot "$ROOT"/scripts/tfs-payout.png

sleep 3.5
echo "== M7 (next round study — fresh deal, gate re-armed)"
measure /tmp/m7.json

echo "== console buffer"
ab console

echo "== ASSERTIONS"
W1="$W1" W2="$W2" W3="$W3" python3 - <<'PY'
import json
import os

def load(p):
    s = open(p).read().strip()
    d = json.loads(s)
    if isinstance(d, str):
        d = json.loads(d)
    return d

m1, m2, m3, m4, m5, m6, m7 = (load(f'/tmp/m{i}.json') for i in range(1, 8))
ok = True

def check(name, cond, extra=''):
    global ok
    print(('PASS  ' if cond else 'FAIL  ') + name + (f'  [{extra}]' if extra else ''))
    if not cond:
        ok = False

words = [os.environ['W1'], os.environ['W2'], os.environ['W3']]

# the dealt words must match the pinned-seed prediction (the same deal map
# posted to the page) — proves the seed hook took on THIS dataset
check('round 1 dealt the predicted sentence',
      all(any(c['w'] == w for c in m1['cells']) for w in words),
      f"predicted {' | '.join(words)} vs dealt {sorted({c['w'] for c in m1['cells']})}")

def inst(cells, w):
    return sorted([c for c in cells if c['w'] == w], key=lambda c: c['y'])

def tray(cells, w):   # bottom-most instance
    i = inst(cells, w)
    return i[-1] if i else None

def slot(cells, w):   # top-most non-tray instance (study card in m1/m2 — unused; skeleton in m3+)
    i = inst(cells, w)
    return i[0] if i else None

def same(a, b):
    return bool(a) and bool(b) and all(abs(a[k] - b[k]) < 0.6 for k in ('x', 'y', 'wd', 'ht'))

def rect(c):
    return None if not c else f"x={c['x']} y={c['y']} w={c['wd']} h={c['ht']} o={c['o']}"

# 0) THE READY GATE — study waits for the button; the bank is inert
check('phase MEMORIZE at m1 (round opens in untimed study)',
      any(t.startswith('MEMORIZE') for t in m1['phase']))
check('READY button present during study (m1)', m1['ready'])
check('tray tap during study is INERT (phase still MEMORIZE at m2)',
      any(t.startswith('MEMORIZE') for t in m2['phase']))
check('tray[first word] still live after the inert tap (not spent)',
      tray(m2['cells'], words[0])['o'] == '1')
check('tray[first word] unmoved by the inert tap (m1→m2)',
      same(tray(m1['cells'], words[0]), tray(m2['cells'], words[0])))
check('READY still armed after the inert tap (m2)', m2['ready'])
check('phase BUILD after READY (m3, zero words placed)',
      any(t.startswith('BUILD') for t in m3['phase']))
check('READY gone once building (m3)', not m3['ready'])

# 1) THE core ask: tray frozen across the READY flip and every spend
for w in words:
    t1, t3, t4, t5, t6 = (tray(m['cells'], w) for m in (m1, m3, m4, m5, m6))
    check(f'tray[{w}] m1→m3 identical (READY study→build flip)', same(t1, t3), f"{rect(t1)} vs {rect(t3)}")
    check(f'tray[{w}] m3→m4 identical (first spend)', same(t3, t4))
    check(f'tray[{w}] m4→m5 identical (sibling spent)', same(t4, t5))
    check(f'tray[{w}] m5→m6 identical (stays mounted under payout card)', same(t5, t6))

# 2) skeleton frozen while filling — and through payout (overlay, not reflow)
for w in words:
    s3, s4, s5, s6 = (slot(m['cells'], w) for m in (m3, m4, m5, m6))
    check(f'slot[{w}] m3→m4 identical (word materialized in place)', same(s3, s4))
    check(f'slot[{w}] m4→m5 identical (sibling filled)', same(s4, s5))
    check(f'slot[{w}] m5→m6 identical (payout overlays, zero movement)', same(s5, s6))

# 3) visibility = styling only
check('slot[first] hidden at the flip (m3) → visible after tap1 (m4)',
      slot(m3['cells'], words[0])['o'] == '0' and slot(m4['cells'], words[0])['o'] == '1')
check('slot[second] hidden after tap1 → visible after tap2',
      slot(m4['cells'], words[1])['o'] == '0' and slot(m5['cells'], words[1])['o'] == '1')
check('slot[last] visible by payout', slot(m6['cells'], words[2])['o'] == '1')
check('tray[first] hollowed (hidden) after tap1', tray(m4['cells'], words[0])['o'] == '0')
check('tray[second] hollowed after tap2', tray(m5['cells'], words[1])['o'] == '0')
check('tray[last] still live after tap2', tray(m5['cells'], words[2])['o'] == '1')
check('tray[last] hollowed by the last tap (payout)', tray(m6['cells'], words[2])['o'] == '0')

# 4) layout contract: English top, skeleton middle, bank bottom
en_y = m4['en']
slot_ys = [slot(m4['cells'], w)['y'] for w in words]
tray_ys = [tray(m4['cells'], w)['y'] for w in words]
check('English above skeleton above bank',
      en_y is not None and en_y < min(slot_ys) and max(slot_ys) < min(tray_ys),
      f"en y={en_y}, skeleton {min(slot_ys):.0f}–{max(slot_ys):.0f}, bank {min(tray_ys):.0f}")
mid = (min(slot_ys) + max(slot_ys) + 88) / 2
print(f'INFO  skeleton band sits around y≈{mid:.0f}px of the 844px viewport (middle of the stage)')

# 5) phases, payout, combo lane, fresh deal
check('phase BUILD at m4 and m5',
      any(t.startswith('BUILD') for t in m4['phase']) and any(t.startswith('BUILD') for t in m5['phase']))
check('phase ROUND CLEAR at m6', any(t.startswith('ROUND CLEAR') for t in m6['phase']))
check('payout CHIPS plate rendered', m6['chips'] >= 1)
check('combo line appeared during build (in the fixed lane)', m5['combo'])
check('no CLUTCH stamp on a comfortable finish (badge is earned, not free)', not m6['clutch'])
check('next round dealt fresh (MEMORIZE again)', any(t.startswith('MEMORIZE') for t in m7['phase']))
check('gate re-armed on the fresh deal (READY back)', m7['ready'])

# 6) zero-leak skeleton: every outline the SAME width (filled and hollow
#    alike — the parent box of each slot instance is the visible tile).
#    Measured at m3 — the flip moment, all tiles still hollow. Under the
#    old footprint-per-word scheme the outlines differed ~60px; under
#    uniform tiles they must be byte-identical.
slot_pw = [slot(m3['cells'], w)['pw'] for w in words]
check('slot outlines uniform width (zero info leak)',
      len(set(round(p) for p in slot_pw)) == 1,
      f"tile widths = {slot_pw} (word lengths {[len(w) for w in words]})")
check('slot[first-word] tile keeps its width after filling (m3→m4)',
      abs(slot(m3['cells'], words[0])['pw'] - slot(m4['cells'], words[0])['pw']) < 0.6)
longest = max(words, key=len)
wide_tile = slot(m3['cells'], longest)['pw']
check('uniform tile is generous (fits the longest word it was sized to)',
      wide_tile >= len(longest) * 20 + 20,
      f"tile={wide_tile}px, {len(longest)}-char surface needs ≈{len(longest) * 20 + 20}px")

print()
print('ALL CHECKS PASS' if ok else 'SOME CHECKS FAILED — see FAIL lines above')
PY

# ---- PART 2: the long-round overflow path (bank bounding) -----------------
# The app sits at m7 = round-2 study, 390x844. Shrink the viewport until
# even this short round outgrows the stage — the same deficit a 7-8-block
# round hits on a physical phone (sentences ramp to 8 blocks by round 10).
# THE BUG (user report): with a long sentence, pressing READY pushed the
# bottom bank rows outside the frame with no way to scroll to them. THE
# FIX: the bank is a bounded ScrollView — frame stays inside the viewport
# (study AND build), rows scroll inside it, and the READY flip still
# moves nothing.
echo
echo "== SMALL-VIEWPORT PASS (overflow path forced at 280x450)"
ab set viewport 280 450
sleep 1.2

SM="$ROOT"/scripts/tfs-small.js
measure_small() { # $1 = outfile
  ab eval "$(cat "$SM")" | grep -o '{.*}' | sed -e 's/\\"/"/g' -e 's/"$//' > "$1" || true
  echo "--- $1:"; cat "$1"; echo
}

measure_small /tmp/s1.json   # round-2 study at 260x440

ab find text "READY" click
sleep 0.9
measure_small /tmp/s2.json   # build — the phase where the bug bit

# the reachability move: scroll the bank to its bottom
ab eval "(() => { const d = Array.from(document.querySelectorAll('div')); const s = d.filter(el => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.getBoundingClientRect().height > 8).sort((a,b)=>a.getBoundingClientRect().y-b.getBoundingClientRect().y).pop(); if (s) s.scrollTop = s.scrollHeight; return String(s ? Math.round(s.scrollTop) : -1) })()"
sleep 0.4
measure_small /tmp/s3.json   # scrolled to the last row
ab screenshot "$ROOT"/scripts/tfs-small.png

# tap the bottom-most REACHABLE word — one whose rect intersects the frame
# with a visible strip >= 8px. Full visibility is NOT the contract on
# ultra-small frames: a squeezed frame (48px) can be SHORTER than one
# romaji chip (~62px), so "fully inside" is geometrically impossible there.
# The Task-25 contract is reachable AND tappable — the strip must be big
# enough to land a real pointer tap on. Real pointer events.
read -r cx cy < <(python3 - <<'PY'
import json
d = json.load(open('/tmp/s3.json'))
if isinstance(d, str): d = json.loads(d)
f = d['frame']
vis = [c for c in d['words']
       if min(c['b'], f['b']) - max(c['y'], f['y']) >= 8]
w = max(vis, key=lambda c: c['y'])
print(int(w['x'] + w['wd'] / 2), int(max(w['y'], f['y']) + min(w['ht'], f['b'] - max(w['y'], f['y'])) / 2))
PY
)
echo "== click bottom bank word at ($cx,$cy)"
ab mouse move "$cx" "$cy"
ab mouse down left
sleep 0.12
ab mouse up left
sleep 0.5
measure_small /tmp/s4.json   # the tap must register

echo "== SMALL-PASS ASSERTIONS"
python3 - <<'PY'
import json

def load(p):
    s = open(p).read().strip()
    d = json.loads(s)
    if isinstance(d, str):
        d = json.loads(d)
    return d

s1, s2, s3, s4 = (load(f'/tmp/s{i}.json') for i in range(1, 5))
ok = True

def check(name, cond, extra=''):
    global ok
    print(('PASS  ' if cond else 'FAIL  ') + name + (f'  [{extra}]' if extra else ''))
    if not cond:
        ok = False

vh = s2['vh']
check('small: round-2 study measured (MEMORIZE, gate armed)',
      any(t.startswith('MEMORIZE') for t in s1['phase']))
check('small: build measured after READY',
      any(t.startswith('BUILD') for t in s2['phase']))

# the pass is only meaningful if the overflow path is actually live
check('small: bank frame squeezed (scrollHeight > clientHeight — overflow engaged)',
      s2['sh'] is not None and s2['ch'] is not None and s2['sh'] > s2['ch'] + 2,
      f"sh={s2['sh']} ch={s2['ch']}")

# THE reported bug: bottom rows pushed outside the frame
check('small: bank frame inside the viewport during STUDY',
      s1['frame'] and s1['frame']['b'] <= vh + 0.6,
      f"frame bottom {s1['frame'] and s1['frame']['b']} vs viewport {vh}")
check('small: bank frame inside the viewport during BUILD (the bug phase)',
      s2['frame'] and s2['frame']['b'] <= vh + 0.6,
      f"frame bottom {s2['frame'] and s2['frame']['b']} vs viewport {vh}")

# the READY flip still moves nothing — even under squeeze
top1 = min(s1['words'], key=lambda c: c['y'])
top2 = next((c for c in s2['words'] if c['w'] == top1['w']), None)
check('small: top bank row unmoved by the READY flip (under squeeze)',
      top2 and abs(top1['x'] - top2['x']) < 0.6 and abs(top1['y'] - top2['y']) < 0.6,
      f"{top1['w']}: study x={top1['x']} y={top1['y']} vs build x={top2 and top2['x']} y={top2 and top2['y']}")
check('small: bank holds the same words across the flip',
      len(s1['words']) == len(s2['words']) and len(s1['words']) >= 3,
      f"{len(s1['words'])} words")

# reachability: the last row sat below the frame pre-scroll (the overflow
# symptom) and is brought to an intersecting, tappable strip by scrolling.
# Full enclosure is only asserted when the frame is tall enough to enclose
# a chip (frameH >= 70px); below that, a >= 8px visible strip is the honest
# reachability contract (the frame is shorter than the chip itself).
last2 = max(s2['words'], key=lambda c: c['b'])
last3 = next((c for c in s3['words'] if c['w'] == last2['w']), None)
strip3 = last3 and min(last3['b'], s3['frame']['b']) - max(last3['y'], s3['frame']['y'])
frame_h = s3['frame']['h']
check('small: pre-scroll, the last bank row extends below the frame (the overflow symptom)',
      last2['b'] > s2['frame']['b'] + 1,
      f"{last2['w']} bottom {last2['b']} vs frame bottom {s2['frame']['b']}")
if frame_h >= 70:
    check('small: after scroll, the last row fully inside the frame (reachable)',
          bool(last3) and last3['y'] >= s3['frame']['y'] - 1 and last3['b'] <= s3['frame']['b'] + 1,
          f"{last2['w']}: y={last3 and last3['y']} b={last3 and last3['b']} frame {s3['frame']['y']}-{s3['frame']['b']}")
else:
    check('small: after scroll, the last row has a tappable visible strip >= 8px (frame shorter than a chip)',
          bool(strip3) and strip3 >= 8,
          f"{last2['w']}: strip {strip3}px inside frame {s3['frame']['y']}-{s3['frame']['b']} (frame h={frame_h}px)")

# the previously-unreachable word is tappable
hollowed = [w['w'] for w in s3['words']
            if w['o'] == '1'
            and next((c for c in s4['words'] if c['w'] == w['w']), None)
            and next(c for c in s4['words'] if c['w'] == w['w'])['o'] == '0']
check('small: bottom word TAPPED after scroll (hollowed or saved-receipt)',
      any(t.startswith('BUILD') for t in s4['phase']) and (bool(hollowed) or s4['saved']),
      f"hollowed={hollowed} saved={s4['saved']}")

print()
print('SMALL-PASS ALL CHECKS PASS' if ok else 'SMALL-PASS SOME CHECKS FAILED — see FAIL lines above')
PY
