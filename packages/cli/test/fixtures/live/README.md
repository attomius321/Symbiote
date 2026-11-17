Real records for Live's wires (V112a), copied as Symbiote wrote them, read by
`packages/cli/test/live-wires-real.test.ts`:

- `hv13b/`: HV13b's run of 15 November 2026 in the scratch repository `loc` (`durations`, `npm test`):
  issues #13 and #14 let in by the label watch, classified, started, landed through the merge queue.
  `symbiote/` is its records' folder; `state/merges.json` its merge queue (from its own cache).
- `hv12/`: HV12's run of 14 November 2026 in the same repository: a usage pause, requests waiting
  for the person's merge, two writers stopped by the sandbox, a queue landing that conflicted and
  went back to its writer as `hive.land`.
- `hv4/`: this repository's HV4 workspace of 2 November 2026 (`feature/hive-pull-requests`): three
  rounds of `hive.review`, then stopped after 3 rounds.

Trimmed: the checks' and the reviews' outputs and findings, and a message's text past 200
characters, which the wires do not read. Each record is otherwise as written: its final state, so
the relations that held during the run are tested in `live-wires.test.ts`.
- `off/` (V112e): this repository's Hive off of 2 November 2026, 19:49:22: three workspaces paused
  at their step (`spike/hv6-graph-measurement` and `fix/hive-turn-end-flaky-tests-verdict` writing,
  `feature/redesign-of-the-app` checking), the check and the writers stopped. Its workspace records
  keep their title, start, `hive` and `via`, their brief and worktree left out.
