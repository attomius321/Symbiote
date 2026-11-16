# Journal: V112 — Live: Hive's working groups as a graph

[Index](../JOURNAL.md) · [Plan](../plan/v112-live.md)

## V112a spike — what the stream hears of Hive today (2026-11-16, branch `feature/v112a-live-wires`)

Read what Hive, the issues and the merge queue record (`hive-record.ts`, `issue-record.ts`,
`issue-queue.ts`, `merge-queue.ts`; the real records of this repository's `symbiote/hive/`, HV12's
in `/tmp/hv12-real/loc/symbiote/` and HV13b's in `/tmp/hv10a-reach/loc/symbiote/` with its merge
queue in `~/.cache/symbiote-hv13b/state/`), against each wire the design draws
(`spikes/hive-constellation/src/states.js`). Then measured today's stream (`2c27c19`): a real
`symbiote view` on a scratch repository with HV13b's records, and a script timing each write to the
first event `/api/events` sends about it, 10 writes each.

**Learned**:
- **Hive's event files are watched, but no part carries them**: an append to
  `hive/<branch>.jsonl` comes back in 31 ms (median; max 32) as a `touched` event and nothing
  else. The `workspaces` part is read, and its JSON does not change.
- **The issues' records are not heard at all**: 0 of 10 `let-in` appends to `issues/14.jsonl`
  sent anything. `issues/` is not a watched folder and `partsOfRecord` gives it no part, so even
  the safety read sends nothing for them.
- **The merge queue's file is heard**: `merges.json` reaches the `merges` part in 42 ms (median;
  max 50).
- **Everything the design draws is recorded**: Hive's messages (`message`, then `taken` and
  `sent`), checks and reviews with their starts, pushes, landings, pauses with their reason, stops
  with their kind, requests with their last read, the writer's spend (`spent.at`, written only when
  it changes by a step), the label watch's last read (`issues/watch.json`), the queue's waits and
  the issue it is classifying (`issues/queue.json`), who started a workspace (its record's `issue`
  and `via`). No new record is needed.
- **A `hive.review` follows its `review` by 40–58 ms** in this repository's records (three rounds
  of 2 November): with one read of a part every 250 ms at most (decision 899), its wire should come
  about 250 ms after it.
- **The Overview's words for Hive are the viewer's** (`overview/feed.ts`): the server cannot use
  them. One module both import, at a subpath of core, keeps one set (decision 1147).

## V112a — the wires' words: a `hive` part of `/api/events` (2026-11-16, branch `feature/v112a-live-wires`)

Built the data Live draws its wires from: `liveWires` (`packages/cli/src/live-wires.ts`, pure)
turns Hive's records and events, the issues' events, the merge queue, the issue queue and the
limits into the `hive` part (`packages/core/src/live.ts`), read by `live-read.ts` and sent on the
page's stream. Hive's words are one set in `packages/core/src/hive-words.ts`, the Overview's feed's
moved there; the viewer imports it at runtime through `@symbiote/core/hive-words`. Decisions
1145–1151, 1156.

**Learned**:
- **A part read with a slower one waits for it**: the stream sends a batch's changes once every
  part in it is read. A Hive event changes `hive/`, which reads `workspaces` too; on the first
  replay the wires that came with that read took 200–300 ms against 50 ms alone. `hive` now goes in
  a batch of its own (decision 1156).
- **A replay must keep each line's time**: the first replay appended each line once the previous
  one's wire was heard, so `check-started` came 60 ms after `pushed`, not 4, and measured the 250 ms
  between two reads instead. With each line at its real time: 200 of 200 wires, median 53 ms,
  max 262.
- **`hive.review` waits for the 250 ms between two reads** (decision 899): it follows its review by
  40–58 ms in real records, and comes 257 ms after it is written (median). Lowering `between` for
  this part alone would bring it under 100 ms; not done, the brief's bar is the 60 s safety read.
- **The recursive listing was most of a read**: `readdir(hive, { recursive })` walks every check
  log and kept test, 4 of 6 ms on this repository's 14 records. Skipping a record's whole folder
  (git keeps no branch inside another's name) was wrong: a record outlives its branch, so `spike`
  and a later `spike/x` both have one, and the second was missed (a test). The read skips a
  record's `logs/` and `r<n>/` only: a warm read is 1.9–2.2 ms.
- **The issue queue's answer is most of a read in a real view**: 20 ms median per read (180 reads,
  debug log), the queue's own route 11–28 ms. Cheap enough at 4 reads a second at most; the place
  to look first if Live's reads ever cost.
- **Old stops have no kind**: HV4's stop of 2 November predates HV11's `stop` (decision 1072), so its
  wire says "Stopped" alone; the note is never read (it may hold Claude Code's own error text).
- **Final records replay a moment**: lines after `now` and groups started after it are left out, so
  the real-records tests read HV13b's and HV12's runs at the proofs' moments from the records as
  the runs left them. Relations that hold are the records' final state, so they are tested in unit
  cases.

**Verification**: tests first, each red for the right reason: `hive-words.test.ts` (5),
`live-wires.test.ts` (17, one per kind of source), `live-wires-real.test.ts` (6: HV13b, HV12, HV4, the walk),
`events.test.ts` (4 more), `usage.test.ts` (1 more); `overview-feed.test.ts` unchanged and passing.
The part on a real `symbiote view` built from the branch, on a scratch copy of HV13b's records:
20 replayed rounds of #13, 200 of 200 wires (results in the plan). Read cost on copies of real
records: 1.9–2.2 ms warm on this repository's 14, 1.4–1.5 ms on HV12's 6. The viewer's main script
grows 2,975 bytes. `pnpm check` 4,141 of 4,143 (two load-sensitive tests, passing alone, untouched
here); `pnpm build`; e2e `overview`, `hive-pages`, `events`: 20 of 20.

Not verified: a real Hive run with a writer; the in-process path's delay; a disk without file
events (`/mnt/c`); one wire of 2.6 s on the first replay, not seen again, its cause not found.
