#!/bin/bash
# Parallel + resumable range-request downloader for Tatoeba exports.
set -u
RAW="$(cd "$(dirname "$0")" && pwd)/data/raw"
PARTS=10

fetch_part() {
  local url=$1 start=$2 end=$3 out=$4
  local want=$((end - start + 1))
  # resume: skip only if the existing part is exactly the right size
  if [ -f "$out" ] && [ "$(stat -c%s "$out")" -eq "$want" ]; then
    echo "  skip $out (complete)"
    return 0
  fi
  for t in 1 2 3 4 5 6 7 8; do
    curl -sS -f -r "${start}-${end}" -o "$out" --max-time 300 "$url" && return 0
    sleep 2
  done
  echo "PART FAILED: $out" >&2
  return 1
}

fetch_file() {
  local url=$1 dest=$2
  local size
  size=$(curl -sI "$url" | grep -i content-length | tr -dc '0-9')
  if [ -f "$dest" ] && [ "$(stat -c%s "$dest")" -eq "$size" ]; then
    echo "$dest already complete"; return 0
  fi
  local chunk=$(( (size + PARTS - 1) / PARTS ))
  local pids=()
  for i in $(seq 0 $((PARTS - 1))); do
    local start=$((i * chunk))
    local end=$((start + chunk - 1))
    [ $start -ge $size ] && break
    [ $end -ge $size ] && end=$((size - 1))
    fetch_part "$url" "$start" "$end" "${dest}.part${i}" &
    pids+=($!)
  done
  local fail=0
  for p in "${pids[@]}"; do wait "$p" || fail=1; done
  [ $fail -eq 1 ] && { echo "$dest: some parts failed"; return 1; }
  cat $(ls "${dest}".part* | sort -t t -k3 -n) > "$dest"
  rm -f "${dest}".part*
  local actual
  actual=$(stat -c%s "$dest")
  echo "$dest: $actual / $size"
  [ "$actual" -eq "$size" ] && echo "${dest} OK" || echo "${dest} MISMATCH"
}

fetch_file "https://downloads.tatoeba.org/exports/sentences.tar.bz2" "$RAW/sentences.tar.bz2"
fetch_file "https://downloads.tatoeba.org/exports/links.tar.bz2" "$RAW/links.tar.bz2"
echo "ALL_DOWNLOADS_DONE"
