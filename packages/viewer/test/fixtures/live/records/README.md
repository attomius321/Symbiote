Real records for Live's details card (V112d), copied from the runs V112a's fixtures come from
(`packages/cli/test/fixtures/live/README.md`), around V112c's six moments:

- `hv13b/`: `fix/13-clock-of-a-negative-span` (HV13b, 15 November 2026), for 15:17:24 and 15:17:37.
- `hv12/`: the five workspaces drawn at 13:02:40 and 13:11:45 (HV12, 14 November 2026).
  `fix/8-dur-exits-0-when-an` has no activity: its writer had made no call by 13:02:40.
- `hv4/`: this repository's `feature/hive-pull-requests` (HV4, 2 November 2026), for 08:22:51 and
  08:48:30.

Each has `activity/<branch>.jsonl` (the writer's calls, as `/api/workspaces/activity` reads them),
`hive/<branch>.json` (Hive's record, as `/api/workspaces/hive` reads it) and
`hive/<branch>/logs/<id>.jsonl` (each review's log started by the last moment, as
`/api/workspaces/hive/log` streams it).

Trimmed: the activity keeps the last 12 calls started before each moment and their ends, a
command's text cut at 240 characters and its output at its last 600 (`clipped`); the record keeps
its fields, a check's output cut to its last 300 characters, a review's summary to 400 and its
findings to their defect, files and `kept`; a log keeps its steps, ends and the agent's lines,
without the commands' output, a call's input cut at 240 characters and the agent's words at 400.
Otherwise each line is as Symbiote wrote it: the records go on past the moments, and a reader cuts
them at the moment it is shown.
