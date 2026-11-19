#!/bin/sh
# Writes src/moments.js from the real records (read only): the five moments the takes draw.
cd "$(dirname "$0")/../.." && node spikes/normal-live-design/measure.mjs \
  --export=several@2026-10-31T09:42:00Z,day@2026-11-03T18:30:30Z,nucleus@2026-11-19T09:37:05Z,merge@2026-11-19T09:41:00Z,queue@2026-11-19T12:36:00Z \
  > spikes/normal-live-design/src/moments.js
