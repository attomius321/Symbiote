Real records for normal mode's Live wires (V117b), read by
`packages/cli/test/normal-live-wires.test.ts`: this repository's records at the five moments the
design's proofs draw (`spikes/normal-live-design/`, proofs a-1 to a-5). All times UTC.

- `several/`, 31 October 09:42:00: five agents in a turn, the most at once in the records.
- `day/`, 3 November 18:30:30: three agents in a turn; a plan and a report wait for the person.
- `nucleus/`, 19 November 09:37:05: Nucleus just started `feature/hive-reviewer-words`; the
  person's start declined at 09:36, asked again and confirmed; `feature/v112e-live-page` still
  "in a turn" since 17 November, its session ended unrecorded.
- `merge/`, 19 November 09:41:00: a plan waits; `feature/history-hive-cost` is being checked.
- `queue/`, 19 November 12:36:00: two merges queued, the merger's agent's resolution 14 s before.

Each moment's `symbiote/` holds what was there at that second:

- `workspaces/`: the workspaces open then (started, not finished, not Hive's), their records cut
  to the fields the read takes: no brief, no `by`.
- `threads/`: each one's lines up to that second, at most the last 120 from a session's start;
  texts cut at 300 characters, and each `sent` note's digest made again from its cut message.
- `activity/`: each one's newest line only. The test sets the file's time to its line's: the read
  takes an activity file's time, never its lines.
- `reviews/<branch>/person.json`: the verdicts given by then, their summaries and comments left
  out. The real files are named by the person's email address.
- `nucleus-activity.jsonl`: Nucleus's hour before the moment, both copies of each Symbiote call.

`state/merges.json` is the merge queue's file rewound to that second: entries queued after it
left out, the others in the state they had then (`queued`, `resolving`, `checking`), the checks'
steps and output left out. The file keeps the last merges only: before 19 November 08:43 it keeps
none, so `several/` and `day/` have none.

Stripped everywhere: the home folder (`~`), email addresses, transcript paths. Made by
`node packages/cli/test/fixtures/normal-live/make.mjs` from the records (read only);
`SYMBIOTE_RECORDS` and `SYMBIOTE_STATE` point it elsewhere.
