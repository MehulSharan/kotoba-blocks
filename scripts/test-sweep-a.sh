#!/bin/bash
# test-sweep-a.sh — behavioral verification of polish sweep A (game feel).
# Serves the web export and drives REAL pointer events:
#   1. CLUTCH — round 1 finished with <15% of the build clock left → the
#      CLUTCH badge renders in the payout card (negative case — comfortable
#      finish shows NO badge — is test-fixed-stage.sh's m6 check)
#   2. URGENCY — once the timer enters its final quarter, the fill's
#      opacity PULSES (repeated live samples must spread)
#   3. FAIL — build timeout → TIME'S UP panel, a heart dies (❤️→🤍)
#   4. GAME OVER — the third fail → GAME OVER panel → auto-route to /results
# Every round now opens behind the READY gate (study is untimed): the rig
# presses READY to arm each clock. Round 1's sentence is pinned by the
# run-seed test hook (window.__KB_RUN_SEED) — the predicted deal comes
# from scripts/sd-deal.js, which replicates the engine exactly; later
# rounds are sentence-agnostic (no taps needed — timeout does the work).
set -u
PORT=8101
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
M="$ROOT"/scripts/sa-measure.js
V=/tmp/sa-verdict.txt

pids=$(ss -tlnp 2>/dev/null | grep ":$PORT " | grep -oP 'pid=\K[0-9]+' | sort -u)
for p in $pids; do kill -9 "$p" 2>/dev/null; done
sleep 0.5

cd "$ROOT" && npx expo serve --port "$PORT" > /tmp/expo-serve-sa.log 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT
code=000
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 2 "http://127.0.0.1:$PORT/" 2>/dev/null)
  [ "$code" = "200" ] && break
  sleep 0.5
done
if [ "$code" != "200" ]; then echo "SERVER FAILED"; tail -5 /tmp/expo-serve-sa.log; exit 1; fi
echo "== server up (pid $SERVER_PID)"

ab() { agent-browser "$@" 2>&1; }
: > "$V"
note() { echo "$1" >> "$V"; echo "$1"; }

measure() { # $1 = outfile (silences the echo — the file is the record)
  ab eval "$(cat "$M")" | grep -o '{.*}' | sed -e 's/\\"/"/g' -e 's/"$//' > "$1" || true
  echo "--- $1:"; cat "$1"; echo
}
quiet_measure() {
  ab eval "$(cat "$M")" | grep -o '{.*}' | sed -e 's/\\"/"/g' -e 's/"$//' > "$1" || true
}

jq_get() { # $1 = json file, $2 = python expression over d
  python3 - "$1" "$2" <<'PY'
import json, sys
try:
    d = json.load(open(sys.argv[1]))
    if isinstance(d, str):
        d = json.loads(d)
    print(eval(sys.argv[2]))
except Exception:
    print('x')
PY
}

click_tray_word() { # $1 = word, $2 = json file with tray[]
  local cx cy
  read -r cx cy < <(python3 - "$1" "$2" <<'PY'
import json, sys
word = sys.argv[1]
data = json.load(open(sys.argv[2]))
if isinstance(data, str):
    data = json.loads(data)
inst = [c for c in data['tray'] if c['w'] == word]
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

arm_clock() { # press READY and VERIFY the gate opened.
  # The button has a 620ms entrance (FadeInDown); a find-text click that
  # fires mid-flight grabs stale coordinates and lands below the moving
  # button. On device this cannot happen (real touches hit-test the live
  # box) — the rig just has to wait out the entrance and then confirm.
  sleep 0.7   # let the entrance finish before the first attempt
  for i in 1 2 3; do
    ab find text "READY" click
    sleep 0.5
    quiet_measure /tmp/sa-arm.json
    if grep -q "BUILD" /tmp/sa-arm.json; then
      echo "== clock armed (attempt $i)"
      return 0
    fi
  done
  echo "== WARNING: clock never armed"
  return 1
}

fill_pct() { # $1 = json file → timer fill as % of its track (999 = none)
  jq_get "$1" "(round(d['fills'][0]['w']/d['fills'][0]['pw']*100,1) if d['fills'] else 999)"
}

ab set viewport 390 844
ab open "http://127.0.0.1:$PORT/"
sleep 4
ab console --clear
ab eval "localStorage.setItem('kb-settings', JSON.stringify({state:{sound:true,haptics:true,romajiSubtext:true,hasOnboarded:true},version:0}))"
ab open "http://127.0.0.1:$PORT/"
sleep 4

# pin the run seed + compute the predicted round-1 deal (dataset-agnostic)
SEED=20260101
ab eval "window.__KB_RUN_SEED = $SEED"
readarray -t W < <(node "$ROOT"/scripts/sd-deal.js --json $SEED easy 1 | python3 -c "import json,sys; [print(w) for w in json.load(sys.stdin)['deals'][0]['words']]")
W1="${W[0]}"; W2="${W[1]}"; W3="${W[2]}"
echo "== predicted round-1 key: $W1 / $W2 / $W3"

echo "== navigate: PLAY → ゆっくり"
ab find text "PLAY" click
sleep 1.2
ab find text "ゆっくり" click
sleep 2.5

# ---- ROUND 1: the CLUTCH finish -------------------------------------------
# Easy round 1 = 3 words, 10.5s build clock. Arm the clock (READY), place
# the first word with no timing pressure, then drive the LAST TWO TAPS
# off the live timer fill: word 2 once the clock is ≤60%, word 3 once
# it's ≤11% — the finish lands at ~4–9% remaining, deterministically
# inside the <15% CLUTCH window no matter how fast or slow the rig's
# clicks are.
measure /tmp/sa-r1.json
arm_clock
click_tray_word "$W1" /tmp/sa-r1.json
for i in $(seq 1 40); do
  quiet_measure /tmp/sa-p1.json
  P=$(fill_pct /tmp/sa-p1.json)
  echo "  timer at ${P}% (waiting ≤60 for $W2)"
  awk "BEGIN{exit !($P <= 60)}" && break
  sleep 0.3
done
click_tray_word "$W2" /tmp/sa-r1.json
for i in $(seq 1 40); do
  quiet_measure /tmp/sa-p2.json
  P=$(fill_pct /tmp/sa-p2.json)
  echo "  timer at ${P}% (waiting ≤11 for $W3)"
  awk "BEGIN{exit !($P <= 11)}" && break
  sleep 0.15
done
click_tray_word "$W3" /tmp/sa-r1.json
sleep 0.7
measure /tmp/sa-c.json
ab screenshot "$ROOT"/scripts/sa-clutch.png

python3 - /tmp/sa-c.json >> "$V" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
if isinstance(d, str):
    d = json.loads(d)
ph = ' '.join(d['phase'])
ok = bool(d['clutch']) and ph.startswith('ROUND CLEAR') and d['hearts']['alive'] == 3
print(('PASS  ' if ok else 'FAIL  ') +
      f"round 1 CLUTCH: badge={d['clutch']} phase={ph!r} hearts={d['hearts']}")
PY

# ---- ROUND 2: urgency pulse + timeout fail --------------------------------
sleep 3.5   # payout replay + auto-advance into round 2
for i in $(seq 1 15); do
  quiet_measure /tmp/sa-r2.json
  grep -q "MEMORIZE" /tmp/sa-r2.json && break
  sleep 1
done
echo "== round 2: arming the clock (no taps — timeout is the test)"
arm_clock

# poll the fill down into the urgency zone (≤27% of the track)
for i in $(seq 1 25); do
  quiet_measure /tmp/sa-p.json
  P=$(jq_get /tmp/sa-p.json "(round(d['fills'][0]['w']/d['fills'][0]['pw']*100,1) if d['fills'] else 999)")
  echo "  timer at ${P}%"
  awk "BEGIN{exit !($P <= 27)}" && break
  sleep 1
done

# sample the live opacity while urgent (stop early if the fill unmounted)
OPS=""
for s in 1 2 3 4; do
  O=$(jq_get /tmp/sa-p.json "(d['fills'][0]['o'] if d['fills'] else 'x')")
  [ "$O" = "x" ] && break
  OPS="$OPS $O"
  [ "$s" = "4" ] && break
  sleep 0.25
  quiet_measure /tmp/sa-p.json
done
echo "  urgency opacity samples:$OPS"
echo "URGENCY_SAMPLES='$OPS'" > /tmp/sa-ops.txt

# let the clock run out → TIME'S UP
for i in $(seq 1 25); do
  quiet_measure /tmp/sa-f2.json
  grep -q "TIME" /tmp/sa-f2.json && break
  sleep 1
done
ab screenshot "$ROOT"/scripts/sa-fail.png

python3 - /tmp/sa-f2.json /tmp/sa-ops.txt >> "$V" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
if isinstance(d, str):
    d = json.loads(d)
ops = [float(x) for x in open(sys.argv[2]).read().split("'")[1].split()]
ph = ' '.join(d['phase'])
spread = (max(ops) - min(ops)) if len(ops) >= 2 else 0
ok_pulse = len(ops) >= 2 and spread > 0.08
print(('PASS  ' if ok_pulse else 'FAIL  ') +
      f"urgency pulse: samples={ops} spread={spread:.3f}")
ok_fail = 'TIME' in ph and d['hearts']['alive'] == 2 and d['hearts']['dead'] == 1
print(('PASS  ' if ok_fail else 'FAIL  ') +
      f"round 2 fail: phase={ph!r} hearts={d['hearts']} (expected 2 alive / 1 dead)")
PY

# ---- ROUND 3: second fail ---------------------------------------------------
for i in $(seq 1 15); do
  quiet_measure /tmp/sa-r3.json
  grep -qE "MEMORIZE|BUILD" /tmp/sa-r3.json && break
  sleep 1
done
arm_clock
for i in $(seq 1 25); do
  quiet_measure /tmp/sa-f3.json
  grep -q "TIME" /tmp/sa-f3.json && break
  sleep 1
done
python3 - /tmp/sa-f3.json >> "$V" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
if isinstance(d, str):
    d = json.loads(d)
ok = d['hearts']['alive'] == 1 and d['hearts']['dead'] == 2
print(('PASS  ' if ok else 'FAIL  ') +
      f"round 3 fail: hearts={d['hearts']} (expected 1 alive / 2 dead)")
PY

# ---- ROUND 4: game over → results ------------------------------------------
for i in $(seq 1 15); do
  quiet_measure /tmp/sa-r4.json
  grep -qE "MEMORIZE|BUILD" /tmp/sa-r4.json && break
  sleep 1
done
arm_clock
GO_SEEN=0
for i in $(seq 1 35); do
  quiet_measure /tmp/sa-f4.json
  if grep -q "GAME OVER" /tmp/sa-f4.json; then
    GO_SEEN=1
    ab screenshot "$ROOT"/scripts/sa-gameover.png
    break
  fi
  grep -q "points" /tmp/sa-f4.json && break
  sleep 0.8
done
sleep 4
measure /tmp/sa-res.json
ab screenshot "$ROOT"/scripts/sa-results.png
URL=$(ab eval "location.href")
echo "== url: $URL"

python3 - "$GO_SEEN" /tmp/sa-res.json "$URL" >> "$V" <<'PY'
import json, sys
go_seen = sys.argv[1] == '1'
d = json.load(open(sys.argv[2]))
if isinstance(d, str):
    d = json.loads(d)
url = sys.argv[3]
ok_go = go_seen or 'GAME OVER' in ' '.join(d.get('phase', []))
print(('PASS  ' if ok_go else 'FAIL  ') +
      f"game over reached: panel_seen={go_seen} final_phase={' '.join(d['phase'])!r}")
ok_res = bool(d['resultsish']) and d['hearts']['alive'] == 0 and 'results' in url
print(('PASS  ' if ok_res else 'FAIL  ') +
      f"results screen: resultsish={d['resultsish']} hearts={d['hearts']} url_has_results={'results' in url}")
PY

echo "== console buffer"
ab console
if ab console | grep -viE "useNativeDriver|RCTAnimation|autolinking" | grep -iqE "error"; then
  note "FAIL  console has errors (see buffer above)"
else
  note "PASS  console clean (no errors)"
fi

echo
echo "== VERDICT"
cat "$V"
if grep -q "^FAIL" "$V"; then
  echo "SWEEP-A BEHAVIORAL TEST: SOME CHECKS FAILED"
  exit 1
fi
echo "SWEEP-A BEHAVIORAL TEST: ALL CHECKS PASS"
