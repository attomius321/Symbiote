#!/bin/sh
# AR3 trial 2: 6 recorded round-1 reviews of TestCase, each rerun at four settings, one at a time;
# stops when a usage window reaches 80 %.
cd "$(dirname "$0")"
REC=../../../coverage/ar3/records/testcase
OUT=/home/anton/ar3-t2
mkdir -p $OUT
# feature/geocoding ran on 2026-11-17 (coverage/ar3/trials-day1.json)
for b in feature/scheduler feature/trends-data feature/search-ui feature/land-data feature/trends-ui; do
  for s in "opus high" "opus medium" "opus xhigh" "sonnet high"; do
    node ../usage.mjs 80 > /dev/null || { echo "usage at 80 %: stopped"; exit 2; }
    node review.mjs /home/anton/projects/TestCase $REC $b $s $OUT
  done
done
