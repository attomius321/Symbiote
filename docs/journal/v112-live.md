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
