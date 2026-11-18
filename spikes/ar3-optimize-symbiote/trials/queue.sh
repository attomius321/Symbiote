#!/bin/bash
# AR3: run trial jobs two at a time; before each start, wait while the subscription's 5-hour or
# weekly window is at or over 70 % (re-read every 5 minutes). Each job's line: a command run in
# this folder.
# Usage: ./queue.sh jobs.txt
cd "$(dirname "$0")"
JOBS="$1"
running=0
gate() {
  while true; do
    out=$(node ../usage.mjs 70 2>&1); code=$?
    [ $code -eq 0 ] && return 0
    echo "$(date -u +%H:%M) waiting: $(echo "$out" | head -1)"
    sleep 300
  done
}
while IFS= read -r job; do
  [ -z "$job" ] && continue
  case "$job" in \#*) continue ;; esac
  name=$(echo "$job" | awk '{print $NF}')
  while [ "$(jobs -r | wc -l)" -ge 2 ]; do sleep 20; done
  gate
  echo "$(date -u +%H:%M) start: $job"
  sh -c "$job" < /dev/null &
  sleep 30
done < "$JOBS"
wait
echo "$(date -u +%H:%M) queue done"
