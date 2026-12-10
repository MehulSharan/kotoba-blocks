#!/bin/bash
# serve-app.sh — keep the expo web export alive while running a sequence of
# agent-browser commands, then shut down.
#   ./serve-app.sh <command-file>
# Command-file line formats:
#   <anything>                 → passed to agent-browser verbatim (word-split, no quote parsing)
#   JS: <file.js>              → agent-browser eval "$(cat <file.js>)"
#   SETSTORAGE: <key> <file>   → agent-browser storage local set <key> "$(cat <file>)"
set -u
PORT=8100
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CMDS="$1"

# a previous server may still be holding the port with a STALE in-memory
# bundle — always clear it first or we test old code against a new dist
pids=$(ss -tlnp 2>/dev/null | grep ":$PORT " | grep -oP 'pid=\K[0-9]+' | sort -u)
for p in $pids; do kill -9 "$p" 2>/dev/null; done
sleep 0.5

cd "$ROOT" && npx expo serve --port $PORT > /tmp/expo-serve.log 2>&1 &
SERVER_PID=$!
for i in $(seq 1 40); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 2 "http://localhost:$PORT/" 2>/dev/null)
  if [ "$code" = "200" ]; then break; fi
  sleep 0.5
done
if [ "${code:-000}" != "200" ]; then
  echo "SERVER FAILED TO START:"; tail -5 /tmp/expo-serve.log; kill $SERVER_PID 2>/dev/null; exit 1
fi
echo "server up (pid $SERVER_PID)"

while IFS= read -r line; do
  [ -z "$line" ] && continue
  case "$line" in \#*) continue ;; esac
  echo "=== $line"
  case "$line" in
    JS:*)
      f="${line#JS: }"
      agent-browser eval "$(cat "$f")" 2>&1
      ;;
    SETSTORAGE:*)
      rest="${line#SETSTORAGE: }"
      k="${rest%% *}"
      f="${rest#* }"
      agent-browser storage local set "$k" "$(cat "$f")" 2>&1
      ;;
    *)
      eval "agent-browser $line" 2>&1
      ;;
  esac
done < "$CMDS"

kill $SERVER_PID 2>/dev/null
echo "server down"
