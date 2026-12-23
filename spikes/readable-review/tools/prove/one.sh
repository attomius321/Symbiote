#!/usr/bin/env bash
# one.sh <merge> [workers]: one merged change from start to finish. What is left for a person is printed at the end.
#
# WORK: a folder of your own with a short path, such as /tmp/w. Some browser tests look for a file's
# path on one row of a terminal, and fail when the path is long. A change takes about 3 GB there.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
REPO=$(git -C "$here" rev-parse --show-toplevel)
export REPO
merge=$1 workers=${2:-6} dir=${WORK:?a folder with a short path}/$1
base=$(git -C "$REPO" merge-base "$merge^1" "$merge^2")
head=$(git -C "$REPO" rev-parse "$merge^2")
export npm_config_manage_package_manager_versions=false
# On another disk pnpm looks for a store of its own, which is empty: both copies install from this one.
pnpm_config_store_dir=$(cd "$REPO" && pnpm store path)
export pnpm_config_store_dir
copy() { # the change as it was when it was ready for review
  mkdir -p "$1"
  git -C "$REPO" archive "$head" | tar -x -C "$1"
}

[ -e "$dir/w/node_modules" ] || {
  copy "$dir/w"
  cd "$dir/w"
  pnpm install --frozen-lockfile --offline --ignore-scripts >/dev/null
  git init -q
  git add -A
  git -c user.name=x -c user.email=x@example.com commit -qm export
}
git -C "$dir/w" checkout -q -- packages # the last run's breaks are gone

node "$here/prove.mjs" "$dir" "$base" "$head" "$workers"    # which breaks does no unit test notice?
grep -q '"id"' "$dir/breaks.json" || {
  echo 'nothing to break on these lines'
  exit 0
}
node "$here/old-code.mjs" "$dir" "$base" "$head"            # do the new tests fail on the old code?
node "$here/e2e.mjs" "$dir" build                           # the same breaks, built into the app
node "$here/e2e.mjs" "$dir" base "$workers"                 # every browser test once, nothing broken
node "$here/e2e.mjs" "$dir" run "$workers"                  # which of the rest does no browser test notice?
node "$here/settle.mjs" "$dir"                              # what the compiler sees, and what cannot matter
node "$here/places.mjs" "$dir"
