#!/bin/bash
# test-share.sh — behavioral verification of the share card (the growth
# loop's artifact): one tap on 📤 Share must produce BOTH formats —
#   CAPTURE — a real PNG of the hero card, exactly the card's own box
#             (IHDR-decoded dims == the on-screen ViewShot box; tens of
#             KB of bytes — a blank card would compress to ~3KB)
#   CAPTION  — the emoji text twin: the same numbers the card renders,
#             the earned rank word, the streak line only when a streak
#             exists (C-rank without meta: no 🔥, no NEW BEST, Run complete!)
# Plus the contracts the older rigs lean on: labels unchanged (PLAY
# AGAIN / lowercase points), the hanko stamp byte-identical to sweep B,
# the capture region == the card box, and the Task-22 fold rule — every
# action button inside 390x844 (a row was added to the lobby).
set -u
PORT=8103
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
M="$ROOT"/scripts/sc-measure.js
V=/tmp/sc-verdict.txt

pids=$(ss -tlnp 2>/dev/null | grep ":$PORT " | grep -oP 'pid=\K[0-9]+' | sort -u)
for p in $pids; do kill -9 "$p" 2>/dev/null; done
sleep 0.5

# Rebuild the web export FIRST: `expo serve` happily serves the LAST
# export if dist/ exists (content-hashed chunks) — a stale dist silently
# masks source changes (this bit once: a capture fix ran nowhere until
# the rebuild). Every run proves the code it claims to test.
echo "== rebuilding web export (fresh dist)"
cd "$ROOT" && rm -rf dist && CI=1 npx expo export --platform web > /tmp/sc-export.log 2>&1 || { echo "EXPORT FAILED"; tail -5 /tmp/sc-export.log; exit 1; }

cd "$ROOT" && npx expo serve --port "$PORT" > /tmp/expo-serve-sc.log 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT
code=000
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 2 "http://127.0.0.1:$PORT/" 2>/dev/null)
  [ "$code" = "200" ] && break
  sleep 0.5
done
if [ "$code" != "200" ]; then echo "SERVER FAILED"; tail -5 /tmp/expo-serve-sc.log; exit 1; fi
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

echo "== seed: returning user, 3-day streak (last played yesterday — the sb convention)"
ab eval "localStorage.setItem('kb-settings', JSON.stringify({state:{sound:true,haptics:true,romajiSubtext:true,hasOnboarded:true},version:0}))"
ab eval "(()=>{const dk=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');localStorage.setItem('kb-meta',JSON.stringify({state:{bestScore:{easy:120,normal:0,hard:0},gamesPlayed:7,totalRounds:21,streakCount:3,lastPlayedDay:dk(new Date(Date.now()-86400000))},version:0}))})()"

echo "== RESULTS S (accuracy 100, NEW BEST, streak 3) — layout before the tap"
ab open "http://127.0.0.1:$PORT/results?score=1234&baseScore=1200&bonus=34&hearts=1&rounds=4&difficulty=easy&accuracy=100&perfect=2&notes=3&best=1"
sleep 3
measure /tmp/sc-s.json
ab screenshot "$ROOT"/scripts/sc-s.png

echo "== TAP Share — capture + caption + sheet path (headless: download + clipboard)"
ab find text "📤 Share" click
sleep 2.5
quiet_measure /tmp/sc-s-share.json

echo "== save the captured card PNG (the artifact friends will see)"
ab eval "window.__shareUri" | grep -o 'data:image/png;base64,[A-Za-z0-9+/=]*' | sed 's/^data:image\/png;base64,//' > /tmp/sc-card.b64
tr -d '\n' < /tmp/sc-card.b64 > /tmp/sc-card.b64.nl
base64 -d /tmp/sc-card.b64.nl > "$ROOT"/scripts/sc-card.png
CARD_BYTES=$(stat -c %s "$ROOT"/scripts/sc-card.png 2>/dev/null || echo 0)
echo "card png bytes: $CARD_BYTES"

echo "== RESULTS C (accuracy 60, no meta — no streak, no best) — second format check"
ab eval "localStorage.removeItem('kb-meta')"
ab open "http://127.0.0.1:$PORT/results?score=300&baseScore=300&bonus=0&hearts=0&rounds=2&difficulty=hard&accuracy=60&perfect=0&notes=5&best=0"
sleep 3
ab screenshot "$ROOT"/scripts/sc-c.png
ab find text "📤 Share" click
sleep 2.5
quiet_measure /tmp/sc-c-share.json

echo "== console buffer"
ab console

echo "== ASSERTIONS"
python3 - "$CARD_BYTES" "$V" <<'PY'
import json, sys

def load(p):
    s = open(p).read().strip()
    d = json.loads(s)
    if isinstance(d, str):
        d = json.loads(d)
    return d

card_bytes, verdict = sys.argv[1], sys.argv[2]
card_bytes = int(card_bytes)
s_layout, s_share, c_share = map(load, ['/tmp/sc-s.json', '/tmp/sc-s-share.json', '/tmp/sc-c-share.json'])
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

# ---- layout (before the tap): labels + geometry contracts
h = joined(s_layout)
check('S layout: PLAY AGAIN present', 'PLAY AGAIN' in s_layout['texts'])
check('S layout: lowercase points label (probe compat)', 'points' in s_layout['texts'])
check('S layout: 📤 Share button present', '📤 Share' in s_layout['texts'])
check('S layout: Home button present', 'Home' in s_layout['texts'])
check('S layout: wordmark in card', 'KOTOBA BLOCKS' in h)
check('S layout: card box exists', s_layout['card'] is not None, str(s_layout['card']))
check('S layout: capture region == card box (ViewShot wraps exactly)',
      s_layout['card'] is not None and s_layout['shot'] is not None and
      s_layout['card']['x'] == s_layout['shot']['x'] and s_layout['card']['y'] == s_layout['shot']['y'] and
      s_layout['card']['w'] == s_layout['shot']['w'] and s_layout['card']['h'] == s_layout['shot']['h'],
      f"card={s_layout['card']} shot={s_layout['shot']}")
check('S layout: fold — every action button inside 844',
      s_layout['fold']['maxBottom'] is not None and s_layout['fold']['maxBottom'] < 844,
      f"maxBottom={s_layout['fold']['maxBottom']} buttons={s_layout['fold']['buttons']}")
st = s_layout['stamps'][0] if s_layout['stamps'] else None
check('S layout: hanko stamp letter S, rotated 8° (sweep-B contract held)',
      st is not None and st['t'] == 'S' and '0.139' in (st['tr'] or ''), str(st))

# ---- the share tap (S): capture + caption
sh = s_share.get('share') or {}
png = s_share.get('png') or {}
txt = sh.get('text', '') or ''
check('S share: probe format is png', sh.get('format') == 'png', str(sh.get('format')))
check('S share: real PNG magic', png.get('magic') is True, str(png))
check('S share: capture dims == on-screen ViewShot box',
      png.get('w') == s_layout['shot']['w'] and png.get('h') == s_layout['shot']['h'],
      f"png={png.get('w')}x{png.get('h')} shot={s_layout['shot']['w'] if s_layout['shot'] else '-'}x{s_layout['shot']['h'] if s_layout['shot'] else '-'}")
check('S share: card has real content (bytes > 20k — blank compresses to ~3k)',
      png.get('bytes', 0) > 20000, str(png.get('bytes')))
check('S caption: brand line + NEW BEST', '🧱 KOTOBA BLOCKS — NEW BEST!' in txt, repr(txt[:60]))
check('S caption: score + earned rank word', '1,234 points · かんぺき (S)' in txt)
check('S caption: mode · rounds · accuracy · streak line',
      'yukkuri · 4 rounds · 100% accuracy · 🔥 3-day streak' in txt)
check('S caption: the brand sentence', 'Build Japanese sentences, one block at a time.' in txt)
check('S card file: saved PNG > 20KB', card_bytes > 20000, f'{card_bytes} bytes')

# ---- the share tap (C): no streak, no best — the caption mirrors the card
shc = c_share.get('share') or {}
pngc = c_share.get('png') or {}
txtc = shc.get('text', '') or ''
check('C share: probe format is png', shc.get('format') == 'png', str(shc.get('format')))
check('C share: real PNG magic', pngc.get('magic') is True, str(pngc))
check('C share: capture has real content', pngc.get('bytes', 0) > 20000, str(pngc.get('bytes')))
check('C caption: Run complete! (no NEW BEST)', '🧱 KOTOBA BLOCKS — Run complete!' in txtc)
check('C caption: score + earned rank word', '300 points · がんばった (C)' in txtc)
check('C caption: mode · rounds · accuracy, NO streak line',
      'isogu · 2 rounds · 60% accuracy' in txtc and '🔥' not in txtc)
check('C caption: no NEW BEST claim', 'NEW BEST' not in txtc)

print()
print('ALL CHECKS PASS' if ok else 'SOME CHECKS FAILED — see FAIL lines above')
sys.exit(0 if ok else 1)
PY
RESULT=$?

echo
echo "== VERDICT"
cat "$V"
if grep -q "^FAIL" "$V"; then
  echo "SHARE-CARD BEHAVIORAL TEST: SOME CHECKS FAILED"
  exit 1
fi
echo "SHARE-CARD BEHAVIORAL TEST: ALL CHECKS PASS"
exit $RESULT
