#!/bin/bash
# test-sweep-b.sh — behavioral verification of polish sweep B (screens &
# flow: mascot idle life, streak presence, difficulty card personality,
# screenshot-native results, copy pass). Serves the web export and checks,
# with real page loads at 390x844:
#   HOME    — streak chip states the streak in words; the play-today nudge
#             shows ONLY when the streak is at risk (seeded: 3-day streak,
#             last played yesterday); new subtitle + "runs played" copy;
#             and the mascot BLINKS (an in-page MutationObserver on the
#             SVG — the 140ms eye swap must fire within the watch window)
#   MODES   — three personality cards: JP names + spirit emojis + honest
#             clock/score numbers + the blurb lines; ゆっくり still LAUNCHES
#             the game (the card is the button — same nav contract as the
#             old ChunkyButton picker, which the older rigs depend on)
#   RESULTS — the hero card grades by tap accuracy: S hanko + かんぺき for
#             100%, C hanko + がんばった for 60%; streak row only when a
#             streak exists; wordmark + lowercase "points" (sa-measure
#             probe compat); NEW BEST vs Run complete; PLAY AGAIN relaunches
set -u
PORT=8102
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
M="$ROOT"/scripts/sb-measure.js
V=/tmp/sb-verdict.txt

pids=$(ss -tlnp 2>/dev/null | grep ":$PORT " | grep -oP 'pid=\K[0-9]+' | sort -u)
for p in $pids; do kill -9 "$p" 2>/dev/null; done
sleep 0.5

cd "$ROOT" && npx expo serve --port "$PORT" > /tmp/expo-serve-sb.log 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT
code=000
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 2 "http://127.0.0.1:$PORT/" 2>/dev/null)
  [ "$code" = "200" ] && break
  sleep 0.5
done
if [ "$code" != "200" ]; then echo "SERVER FAILED"; tail -5 /tmp/expo-serve-sb.log; exit 1; fi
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

ab set viewport 390 844
ab open "http://127.0.0.1:$PORT/"
sleep 4
ab console --clear

echo "== seed: returning user + a 3-day streak last played YESTERDAY (at risk)"
ab eval "localStorage.setItem('kb-settings', JSON.stringify({state:{sound:true,haptics:true,romajiSubtext:true,hasOnboarded:true},version:0}))"
ab eval "(()=>{const dk=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');localStorage.setItem('kb-meta',JSON.stringify({state:{bestScore:{easy:120,normal:0,hard:0},gamesPlayed:7,totalRounds:21,streakCount:3,lastPlayedDay:dk(new Date(Date.now()-86400000))},version:0}))})()"
ab open "http://127.0.0.1:$PORT/"
sleep 4

echo "== HOME (streak chip + nudge + copy)"
measure /tmp/sb-home.json
ab screenshot "$ROOT"/scripts/sb-home.png

echo "== mascot blink watch (in-page observer, 6.5s)"
ab eval "window.__blinks=0;window.__mo=new MutationObserver(m=>{window.__blinks+=m.length});window.__mo.observe(document.querySelector('svg'),{subtree:true,childList:true});'watching'"
sleep 6.5
BLINKS=$(ab eval "window.__blinks" | grep -oE '[0-9]+' | head -1)
quiet_measure /tmp/sb-blink.json
SVG_NOW=$(python3 -c "import json;d=json.load(open('/tmp/sb-blink.json'));print(d['svgShape'])" 2>/dev/null || echo x)
if [ "${BLINKS:-0}" -ge 1 ] 2>/dev/null; then
  note "PASS  mascot blinks (mutation records in window: $BLINKS, svg now $SVG_NOW)"
else
  note "FAIL  mascot blinks (mutation records in window: ${BLINKS:-none}, svg now $SVG_NOW)"
fi

echo "== navigate: PLAY → difficulty cards"
ab find text "PLAY" click
sleep 1.5
measure /tmp/sb-modes.json
ab screenshot "$ROOT"/scripts/sb-modes.png

echo "== ゆっくり still launches the game"
ab find text "ゆっくり" click
sleep 3
URL=$(ab eval "location.href")
measure /tmp/sb-launch.json

echo "== RESULTS — S rank (accuracy 100, NEW BEST, streak row present)"
ab open "http://127.0.0.1:$PORT/results?score=1234&baseScore=1200&bonus=34&hearts=1&rounds=4&difficulty=easy&accuracy=100&perfect=2&notes=3&best=1"
sleep 3
measure /tmp/sb-res-s.json
ab screenshot "$ROOT"/scripts/sb-results-s.png

echo "== RESULTS — C rank (accuracy 60, no meta → no streak row)"
ab eval "localStorage.removeItem('kb-meta')"
ab open "http://127.0.0.1:$PORT/results?score=300&baseScore=300&bonus=0&hearts=0&rounds=2&difficulty=hard&accuracy=60&perfect=0&notes=5&best=0"
sleep 3
measure /tmp/sb-res-c.json
ab screenshot "$ROOT"/scripts/sb-results-c.png

echo "== PLAY AGAIN still relaunches the game"
ab find text "PLAY AGAIN" click
sleep 3
URL2=$(ab eval "location.href")

echo "== console buffer"
ab console

echo "== ASSERTIONS"
python3 - "$BLINKS" "$URL" "$URL2" "$V" <<'PY'
import json, sys

def load(p):
    s = open(p).read().strip()
    d = json.loads(s)
    if isinstance(d, str):
        d = json.loads(d)
    return d

blinks, url, url2, verdict = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
home, modes, launch, res_s, res_c = map(load, ['/tmp/sb-home.json', '/tmp/sb-modes.json', '/tmp/sb-launch.json', '/tmp/sb-res-s.json', '/tmp/sb-res-c.json'])
ok = True

def check(name, cond, extra=''):
    global ok
    line = ('PASS  ' if cond else 'FAIL  ') + name + (f'  [{extra}]' if extra else '')
    print(line)
    with open(verdict, 'a') as f:
        f.write(line + '\n')
    if not cond:
        ok = False

def joined(d):
    return ' | '.join(d['texts'])

# ---- HOME: streak presence + copy
h = joined(home)
check('home: streak chip in words (🔥 3-day streak)', '🔥 3-day streak' in h)
check('home: play-today nudge (streak at risk, played yesterday)',
      'Play today to keep your streak alive! 🔥' in h)
check('home: new subtitle (one block at a time)',
      'Build Japanese sentences, one block at a time.' in h)
check('home: runs-played copy (7 runs played)', '7 runs played' in h)
check('home: PLAY button present (rig compat)', 'PLAY' in home['texts'])
check('home: mascot SVG present', home['svgShape'] is not None, str(home['svgShape']))

# ---- MODES: personality cards
m = joined(modes)
check('modes: ゆっくり card', 'ゆっくり' in modes['texts'])
check('modes: ふつう card', 'ふつう' in modes['texts'])
check('modes: いそぐ card', 'いそぐ' in modes['texts'])
check('modes: spirit emojis (🐢 🚶 🏃)', '🐢' in m and '🚶' in m and '🏃' in m)
check('modes: honest clock numbers (clock ×1.4)', 'clock ×1.4' in m)
check('modes: honest score numbers (score ×2)', 'score ×2' in m)
check('modes: yukkuri blurb', 'Take your time and learn the flow.' in m)
check('modes: isogu blurb', 'One heart. All the glory.' in m)
check('modes: names-are-real-words note', 'real Japanese' in m)

# ---- LAUNCH: the card is the button
check('launch: ゆっくり card routes to /game', '/game' in url, url)
check('launch: game opened behind the READY gate (MEMORIZE visible)',
      'MEMORIZE' in joined(launch))
check('launch: READY button armed', 'READY' in launch['texts'])

# ---- RESULTS S: accuracy 100 → S + かんぺき + NEW BEST + streak row
s = joined(res_s)
check('results S: NEW BEST! title', 'NEW BEST!' in res_s['texts'])
check('results S: hanko letter is exactly S (stamp leaf)', 'S' in res_s['texts'])
check('results S: かんぺき caption', 'かんぺき' in s)
check('results S: streak row present (seeded streak 3)', 'Day streak' in s)
check('results S: wordmark in card (KOTOBA BLOCKS)', 'KOTOBA BLOCKS' in s)
check('results S: lowercase points label (probe compat)', 'points' in res_s['texts'])
check('results S: score formatted 1,234', '1,234' in res_s['texts'])
check('results S: heart bonus line', 'heart bonus' in s)
check('results S: PLAY AGAIN present', 'PLAY AGAIN' in res_s['texts'])
st = res_s['stamps'][0] if res_s['stamps'] else None
check('results S: one hanko stamp, letter S', st is not None and st['t'] == 'S',
      str(st))
check('results S: stamp rotated (matrix, sin8°≈0.139)',
      st is not None and '0.139' in (st['tr'] or ''), str(st['tr'] if st else None))
check('results S: stamp pinned top-right of the card (x>270, y<420)',
      st is not None and st['x'] > 270 and st['y'] < 420,
      f"x={st['x'] if st else '-'} y={st['y'] if st else '-'}")

# ---- RESULTS C: accuracy 60 → C + がんばった + no streak row
c = joined(res_c)
check('results C: Run complete! title', 'Run complete!' in res_c['texts'])
check('results C: hanko letter is exactly C (stamp leaf)', 'C' in res_c['texts'])
check('results C: がんばった caption', 'がんばった' in c)
check('results C: NO streak row without a streak', 'Day streak' not in c)
check('results C: hard kicker (いそぐ · isogu)', 'いそぐ · isogu' in c)
check('results C: no bonus line at bonus 0', 'heart bonus' not in c)
stc = res_c['stamps'][0] if res_c['stamps'] else None
check('results C: hanko stamp grades C', stc is not None and stc['t'] == 'C',
      str(stc))

# ---- PLAY AGAIN
check('results: PLAY AGAIN relaunches /game', '/game' in url2, url2)

print()
print('ALL CHECKS PASS' if ok else 'SOME CHECKS FAILED — see FAIL lines above')
sys.exit(0 if ok else 1)
PY
RESULT=$?

echo
echo "== VERDICT"
cat "$V"
if grep -q "^FAIL" "$V"; then
  echo "SWEEP-B BEHAVIORAL TEST: SOME CHECKS FAILED"
  exit 1
fi
echo "SWEEP-B BEHAVIORAL TEST: ALL CHECKS PASS"
exit $RESULT
