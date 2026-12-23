#!/usr/bin/env bash
# Runs glass-cost.cjs on an Xvfb of its own (a free number from 160 up), stopped by its pid. About a
# minute; ROUNDS=1 for a quick look. Run it with nothing else at work on the machine.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
electron="${ELECTRON:-$here/../../packages/desktop/node_modules/electron/dist/electron}"
for n in $(seq 160 199); do [ -e "/tmp/.X$n-lock" ] || break; done
Xvfb ":$n" -screen 0 2560x1440x24 -nolisten unix -listen tcp -ac >/dev/null 2>&1 &
display=$!
profile="$(mktemp -d)"
trap 'kill "$display"; rm -rf "$profile"' EXIT
sleep 1
env -u WAYLAND_DISPLAY PROFILE="$profile" DISPLAY="127.0.0.1:$n" timeout 120 "$electron" "$here/glass-cost.cjs" --ozone-platform=x11 --no-sandbox 2>/dev/null
