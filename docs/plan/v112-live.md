# V112 — Live: Hive's working groups as a graph

[Index](../PLAN.md) · [Journal](../journal/v112-live.md)

**Status:** V112a merged into `main` on 2026-11-16 (built 2026-11-16), on branch `feature/v112a-live-wires` (the
workspace's, from `main` at `2c27c19`); the person's OK on 2026-11-16 ("As you suggest"). V112b
merged into `main` on 2026-11-16 as `ccb8b94d` (built 2026-11-16), on branch
`feature/v112b-live-layout` (the workspace's, from `main` at `48a95fc`); the person's OK on
2026-11-16 ("Continue"). V112c merged into `main` on 2026-11-17 as `4aa01118` (built 2026-11-17), on
branch `feature/v112c-live-canvas` (the workspace's, from `main` at `3cd393e`); the person's OK on
2026-11-17 ("Continue"). V112d merged into `main` on 2026-11-17 as `e3b479bc` (built 2026-11-17),
on branch `feature/v112d-live-details` (the workspace's, from `main` at `4aa0111`); the person's OK
on 2026-11-17 ("gO"). V112e built, ready for review (2026-11-17), on branch
`feature/v112e-live-page` (the workspace's, from `main` at `e3b479b`); the person's OK on 2026-11-17
("Ok for both. Go"), the real Hive run included.

**Problem** (the person, after the terminal design: "I would like a graph that represents the
current working groups, like a constellation with all the agents working, and a clear separation
by workspace and branch"; the design `spikes/hive-constellation/`, take B, the spine, merged as
`1cdaf64e`; the page is called **Live**, key `l`). The page draws wires: who talked to whom now.
Today nothing on `/api/events` says it. Hive's events, the issues' records and the merge queue are
on disk, and only the Overview's feed reads Hive's events, through its day read.

Measured on today's build (`2c27c19`): a real `symbiote view` on a scratch repository with HV13b's
records (#13 and #14 of 15 November, `/tmp/hv10a-reach/loc/symbiote/`), a script timing each write
to the first event `/api/events` sends about it, 10 writes each:

| Write | Heard on the stream | What arrives |
|---|---|---|
| A `hive.review` message appended to `hive/<branch>.jsonl` | 10 of 10; median 31 ms, max 32 | a `touched` event naming the file; no part carries the message |
| A `let-in` appended to `issues/14.jsonl` | 0 of 10 | nothing: `issues/` is not watched, and no part reads it, not even the safety read |
| The merge queue's `merges.json` written | 10 of 10; median 42 ms, max 50 | the `merges` part |

In the real records Hive's `hive.review` follows its `review` event by 40–58 ms (three rounds of
2 November in `symbiote/hive/`), and is in the writer's thread 2.5 s later (`sent`).

What causes it:

1. No part of the stream carries Hive's events: the `workspaces` part shows each workspace's step,
   and a line appended to its events changes no summary.
2. `symbiote/issues/` is not among the watched folders (decision 904's `RECORD_FOLDERS`), and
   `partsOfRecord` maps it to no part.
3. The Overview's words for Hive's events are in the viewer (`overview/feed.ts`), where the server
   cannot use them.

**Goal**: the stream sends a seventh part, `hive`: the last minute of messages as wires, the
relations that still hold, the label watch, the issue queue and the limits. One pure function
derives it, in the Overview's words. A message's wire is on the stream within about 300 ms of its
line on disk, not at the 60 s safety read. The other six parts and the Overview stay exactly as
they are.

## The five parts

From the spike README's "What it would take to build", each a workspace of its own, in this order:

| # | Part | Output |
|---|---|---|
| **V112a** | The wires' words | The `hive` part, its type in core, one set of Hive's words, the stream's triggers, the delay measured |
| V112b | The layout (viewer, pure) | `live-layout.ts`: the spine (three regions under three columns), the slots kept per group (its branch, or its issue while it forms; the first free slot, top row first; past six a third row), the stations, the ports, each wire's lane. Tested like `flow.ts`: same input, same picture; a group arriving moves no other. Input: the `workspaces` part's Hive workspaces and this part |
| V112c | The canvas | React Flow at V112b's positions (no dagre): groups as parent nodes, the spine's participants as nodes, one custom edge (the chamfered trace, its chip at the group's end, one pulse per wire `id`). A wire is bright for 30 s by its `at`, faded after, gone after 60 s unless it `holds`. Reduced motion stops the pulse and the breathing ring |
| V112d | The details card and the jumps | The picked group's, station's or participant's card (what it said last: the writer's tool calls from its activity, the reviewer's lines from its log), the hover card, the jumps (Terminal, Run tab, the issue, the request), "← Live" in the workspace head |
| V112e | The page and the rest | The sidenav entry and key `l`, the head's figures (`hiveFigures`), forming, landed (30 s) and stopped groups, Hive off, the narrow window, the light theme, e2e per state with the fake agent and `page.route` records, `page-frame` and `targets`, screenshots against the proofs |

## The `hive` part (V112a; V112b and V112c start from it)

The types are core's (`packages/core/src/live.ts`); the viewer imports them as types and adds
`hive?: LiveHive | null` to `Parts` (`shell/events.ts`).

```ts
/** The participants on the spine, in its order: Issues, Hive, Landing. */
export type LiveShared =
  | 'watch' | 'issues' | 'classifier'
  | 'alpha' | 'hive' | 'limits'
  | 'merge-queue' | 'main' | 'forge';
/** A group's stations: its loop, and its request when it lands by one. */
export type LiveStation = 'write' | 'check' | 'review' | 'land' | 'request';
export type LiveEnd = LiveStation | LiveShared;

/** A working group: its branch; before the branch is made, its issue. */
export interface LiveGroup { branch?: string; issue?: number }

export interface LiveWire {
  /** Stable across reads: the canvas pulses a message once. */
  id: string;
  /** The record it came from: Hive's event kind, an issue's event, `queued`, `paused`… */
  kind: string;
  /** Whose station `from` or `to` is; on a wire between two participants, the group it concerns. */
  group?: LiveGroup;
  from: LiveEnd;
  to: LiveEnd;
  tone: HiveTone;   // the feed's: you | run | ok | fail | info | idle
  icon: HiveIcon;   // the feed's thirteen, and tag, classify, queued, spend, push, send, trust, sandbox, held
  words: string;
  /** When it was said; for a relation, since when it holds (ISO). */
  at: string;
  /** A relation that holds now: drawn until it ends, never faded. */
  holds?: true;
}

export interface LiveHive {
  on: boolean;
  /** The last minute's messages and the relations that hold, oldest first. */
  wires: LiveWire[];
  watch: { on: boolean; every: number; at?: string };
  /** As `GET /api/issues/queue` answers it; null with the label watch off. */
  queue: IssueQueueAnswer | null;
  /** As `GET /api/hive/pacing` answers it, with Claude's usage as last read. */
  limits: HivePacingSetting & { usage?: UsageSubscription };
}
```

Groups never talk to each other: Hive or a shared participant is always one end, so one `group`
says whose station an end is. The groups themselves (their step, round, title) are the
`workspaces` part's; a forming group is an entry of `queue`.

## Who talks to whom

The words are the feed's where it has them; the others are new, in the same module.

**Hive's events** (`hive/<branch>.jsonl`; the group is the branch):

| Kind | From → to | Tone | Words |
|---|---|---|---|
| `started` | `hive` → write; from an issue `issues` → write; by Alpha Ceph (`via: nucleus`) `alpha` → write | idle | Started from its brief |
| `writer-started` | hive → write | run | Started its writer |
| `message` | hive → write | run; `hive.land` fail | by key: Sent the check's failure, Sent the review's defects, Asked to commit, Asked to go on, Asked to merge main in, Approved its plan, Told to decide: no one answers |
| `send-failed` | hive → write | fail | Message not delivered |
| `turn-ended` | write → hive | idle | Turn ended |
| `pushed` | write → forge | idle; fail when refused | Pushed 97ea058, Push refused |
| `check-started` | hive → check | run | Check started on 97ea058; holds while the record's `check` runs |
| `check`, `check-stopped` | check → hive | ok or fail | Check passed, Check failed: npm test, Check stopped |
| `review-started` | hive → review | run | Running review started; holds while the record's `review` runs |
| `review`, `review-stopped` | review → hive | ok or fail | 2 defects proven by failing tests, Review passed: no defect proven, Review failed, Review stopped |
| `land-queued` | land → merge-queue | run | Queued to land in main |
| `landed` | land → main | ok | Landed in main, pushed |
| `land-failed` | merge-queue → hive | fail | Landing failed: conflict |
| `stuck` | `budget` limits → write; `sandbox` write → limits; any other hive → write | fail | Stopped: $25.02 of $25.00, Stopped: the sandbox refused a host, Stopped after 3 rounds… |
| `paused`, `goes-on` | limits → write | info | Paused for usage, Goes on |
| `restarted`, `rounds-again` | hive → write | run | Started its writer again, Started its rounds again |
| `answered` | write → hive | ok | Answered with a report |
| `request-opened`, `request-updated` | request → forge | run | Opened its request, Updated its request |
| `request-reviewed`, `request-review-failed` | hive → forge | idle or fail | Review posted: 3 findings, Review not posted |
| `request-merged`, `request-closed` | forge → request | ok or fail | Its request was merged, Its request was closed |
| the writer's spend read (the record's `spent.at`) | write → limits | idle | Spend read: $9.37 of $25 |

**The issues' events** (`issues/<n>.jsonl`; the group is the issue):

| Kind | From → to | Words |
|---|---|---|
| `let-in` | watch → issues | Let in #13, #14 (the let-ins of one watch read, one wire) |
| `left-out`, `out` | watch → issues | Left out #15; #13 left the queue |
| `classified`, `classified-again`, `failed` | classifier → issues | #14: take, #14: asked its author, #14: declined, #14: classifier failed |
| `paused`, `goes-on` | limits → issues | #3: start held, #3 goes on |

**Relations that hold** (from the records' state now; `holds: true`):

| Relation | From → to | Words |
|---|---|---|
| Hive's merge queue entry, queued | land → merge-queue | Queued 2nd |
| The same, merging | merge-queue → main | Merging into main |
| An open request, as last read | request → forge, violet | #9: waits for your merge; #9: conflicts with main |
| A pause for usage or unknown usage | limits → write | Held for usage |
| A pause for trust | hive → write, violet | Start held: folder not trusted |
| The issue queue's waits | issues → the forming group's write, or issues → classifier | Waits: 1 at once, Held for your Start in Hive, Classifying, Starting, Waits its turn |

**No wire** for Hive's own bookkeeping: the step marks (`reviewing`, `landing`, `checking`), a
message's `taken` and `sent` (its wire stands), `off`, `on`, `stopped`, `orphan-killed`,
`processes-stopped`; an issue's `started` (Hive's draws it); an issue's answers on the forge
(`due`, `answered`, `labelled`, `closed`, `judged`, `write-failed`, `not-written`, `marked`).

**What is not recorded.** Everything the design draws is recorded: no new record is needed. Two
limits: the writer's spend is written only when it changed by a step (`noteSpent`), so the spend
wire shows changes, not every read; and usage reads stay in memory, so a usage change reaches the
page at the part's next read (60 s at most; its copy is read every 5 minutes anyway).

## One set of words

`packages/core/src/hive-words.ts` holds Hive's words: the feed's moved there, and the new ones.
It imports nothing. The CLI uses it for the wires; the viewer imports it at runtime through a
subpath, `@symbiote/core/hive-words` (core's `exports`, the viewer's `paths` and Vite alias,
Vitest's alias), its one runtime import from core. The rule "the viewer imports only types from
core" exists because core pulls ts-morph; this file cannot, and a test refuses an import in it.
`overview/feed.ts` takes `what`, `tone` and `icon` from it and keeps its own `about` (the name, the
round, the model).

## The stream

- `hive` joins the parts (`EVENT_PARTS`), read as `live-read.ts` answers it.
- `issues` joins the watched folders. `hive/`, `issues/`, `hive.json`, `config.json` and the merge
  queue's `merges.json` read `hive`; so do writes to `/api/hive`, `/api/issues` and `/api/merges`.
- `hiveEvent` and `appendIssueEvent` tell the stream in-process, as whole writes do
  (`onWritten`): the view that drives Hive hears its own lines where no file event comes
  (`/mnt/c`).
- The usage is the copy the status bar's reads keep (`usageService().kept()`): the part never asks
  the vendor, so no page's first state waits on a usage read.
- Wires older than a minute are left out at each read; the page ages wires by its own clock
  (V112c), since a part is read only on a trigger or the safety read.

## Files

| File | What |
|---|---|
| `packages/core/src/live.ts` | The part's types |
| `packages/core/src/hive-words.ts` | Hive's words, imported by nothing |
| `packages/cli/src/live-wires.ts` | The pure derivation: what is read → `LiveHive` |
| `packages/cli/src/live-read.ts` | The reads: Hive's records and the last minute of their events, the workspace records (`issue`, `via`), the issues' events, `watch.json`, `merges.json`, the queue, pacing, the usage copy; each file parsed again only when its size or time changed |
| `packages/cli/src/events.ts` | The part and its triggers |
| `packages/cli/src/hive-record.ts`, `issue-record.ts`, `file-write.ts` | Appends told in-process |
| `packages/cli/src/usage.ts` | `kept()` |
| `packages/cli/src/server.ts`, `command-view.ts`, `server-context.ts` | Wiring |
| `packages/viewer/src/overview/feed.ts`, `shell/events.ts` | The words from core; the part's type |

## Verification

1. **Tests first** (`packages/cli/test/live-wires.test.ts`): a case per Hive event kind, issue
   event, merge entry state, request, pause reason, queue wait and the spend read; a message
   61 s old left out, a hold kept at any age, ids stable across reads, one wire for an issue's
   start. `test/events.test.ts`: the new triggers, an in-process append reaching the stream.
2. **Real records**: trimmed copies of HV13b's (with the issues and `merges.json`), HV12's (a
   pause, requests, sandbox stops, `land-failed` then `hive.land`) and this repository's (the
   `hive.review` rounds, a stop after 3 rounds) in `packages/cli/test/fixtures/live/`. At the
   proofs' moments (HV13b 15:17:24 and 15:17:37; HV12 13:02:40 and 13:11:45) the wires are the
   README's, in the feed's words. Holds are tested in unit cases: the fixtures keep each record's
   final state.
3. **Nothing else changes**: `overview-feed.test.ts` passes untouched; the other parts' JSON as
   before.
4. **Timing**: the same scratch repository served by this branch's build; #13's real lines
   replayed with their spacing, and a `review` then `hive.review` 50 ms apart; 20 rounds, from each
   append to the `change` carrying its wire's `id`; median and max. Expected about 280 ms for the
   message: the 250 ms between two reads of one part (decision 899) decides it.
5. **Cost**: the part's read on this repository's 14 Hive records and on HV12's, cold and warm,
   budget 5 ms warm; the bundle's size with the subpath import.
6. `pnpm check`, `pnpm build`, the Overview's and Hive's e2e (`overview.spec.ts`,
   `hive-pages.spec.ts`).

**Risks**

| Risk | Mitigation |
|---|---|
| A message older than a minute stays in the part until the next read | The page ages wires by its own clock (V112c); skew only with a browser on another machine |
| A read on every Hive record change costs every page | Files kept by size and time; only event files touched in the last minute read; cost measured |
| A runtime import from core into the viewer | A test refuses any import in `hive-words.ts`; the bundle's size compared |
| No file events on `/mnt/c` | The view driving Hive tells the stream in-process; another view hears at its safety read |

**Order**: the words module (the Overview unchanged), then the derivation's tests and the
derivation, then the reads and the stream, then the measurements.

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1145 | Where Live's wires come from | **The server, as a seventh part of `/api/events`, `hive`: the last minute of messages, the relations that hold, the label watch, the issue queue and the limits; one pure function derives it; the page ages wires by its own clock** | The records are the server's; a part is sent when its JSON changes (897–899) |
| 1146 | A wire's shape | **`{ id, kind, group?, from, to, tone, icon, words, at, holds? }`; an end is a station of `group` or a participant on the spine; a group is its branch, or its issue before the branch is made** | Groups never talk to each other: one `group` says whose station; a stable `id` pulses a message once |
| 1147 | Hive's words | **One set, `packages/core/src/hive-words.ts`, importing nothing; the viewer's one runtime import from core, `@symbiote/core/hive-words`** (narrows the viewer's "types only from core") | The brief: no second set. The rule exists because core pulls ts-morph, which this file cannot |
| 1148 | When the part is read | **`issues/` is watched; Hive's and the issues' appends tell the stream in-process; their files, `merges.json`, `config.json` and `hive.json` read `hive`** (extends 904) | An issue's events reached no part (0 of 10); a file event comes in 31 ms; `/mnt/c` gives none |
| 1149 | Holds | **From the records' state now; wires from their events; a running check or review keeps its start's wire** | The records say what is true now, the events what was said |
| 1150 | Who started a group; what draws nothing | **The issue queue, Alpha Ceph (`via: nucleus`), else Hive; Hive's own bookkeeping and an issue's answers on the forge draw no wire** | The design's participants; one wire per start |
| 1151 | The usage in the part | **The copy the status bar's reads keep: the part never asks the vendor** | The stream reads every part before a page's first state; a first usage read takes seconds |

**Not in V112a (later)**: the layout, the canvas, the details card and the page (V112b–e); no
merger agent for Hive's merges (decision 769); an issue's answers on the forge as wires; a usage
change sent at once.

## As built (V112a)

- **Live's part goes alone** (decision 1156, new): the stream sends the parts read together in one
  change, once all are read. On the first replay a message's wire waited for the `workspaces` read
  that the same file change started: 200–300 ms for the lines that came with one, against 50 ms
  alone. `hive` is now read and sent in a batch of its own (`ALONE` in `events.ts`).
- **A record's logs are not walked**: a recursive listing of `hive/` took 4 of a read's 6 ms on
  this repository's 14 records, walking every check log and kept test. The read skips a record's
  `logs/` and `r<n>/` and walks the rest of its folder: a record outlives its branch, and a later
  branch's name may be inside it (`spike`, then `spike/x`; a test). A workspace's issue and starter
  are read once (they are set at its start).
- **Hive's logs read only `workspaces`**: `hive/<branch>/logs/` and `…/r<n>/` change during a
  check or a review, every output line; they are the Run tab's, not Live's.
- **Words**: a wire's detail follows its words after a dot (`Pushed · 97ea058`, `Stopped · a host
  refused`, `Stopped · $25.02 of $25.00`); an issue's decision is the Issues page's chip (`#14
  taken`, `asked its author`, `refused`, `classification failed`). A stop recorded before HV11's
  kinds (decision 1072; HV4's of 2 November) says "Stopped" alone: its note is never read. The
  Overview's one change: a trust pause reads "Start held: folder not trusted" (it read "Paused for
  usage"); a usage pause it shows as before.
- **Holds**: an issue asked of its author, or taken and about to start, holds nothing (its message
  said it). A queued landing's place counts the queue as it merges: the entry merging first, then
  every queued one, the person's too. A pause while the review waits holds Limits → Review.
- **Replayable moments**: lines after `now` and groups started after it are left out, so the real
  records' tests read each moment of a run from the records as the run left them.
- **The usage copy** is `usageService().claudeKept()`.

**Results.**

| What | Before (`2c27c19`) | V112a |
|---|---|---|
| A Hive event appended by another process (20 replayed rounds of HV13b's #13, each line at its real time) | a `touched` event in 31 ms, no part | its wire on the stream: 200 of 200, median 53 ms, max 262 |
| A `hive.review` sent 50 ms after its review | not sent | 257 ms (median; max 262): decision 899's 250 ms between two reads of one part |
| An issue's `let-in` | 0 of 10 sent | 20 of 20, median 47 ms, max 51 |
| The part's read, warm (cold), on copies of real records | — | 1.9–2.2 ms (11–14) on this repository's 14 Hive records; 1.4–1.5 ms (8–12) on HV12's 6 |
| The part's read in a running view (debug log, 180 reads) | — | median 20 ms, p90 25, max 34: the issue queue's answer is most of it (11–28 ms on its own route) |
| The viewer's main script | 1,283,480 bytes | 1,286,455 (+2,975: `hive-words.ts` alone) |

Tests: `hive-words.test.ts` 5, `live-wires.test.ts` 17 (one per kind of source), `live-wires-real.test.ts`
5 at the proofs' moments (HV13b 15:17:24 and 15:17:37, HV12 13:02:40 and 13:11:45, HV4's rounds)
and 1 of the read's walk,
`events.test.ts` 4 more (the triggers, an issue's file from another process, an append in-process,
`hive` alone), `usage.test.ts` 1 more; `overview-feed.test.ts` unchanged and passing. `pnpm check`:
4,141 of 4,143, the two failures passing alone (the classifier's hostile run reads its progress
while a fake answer may have finished; the syntax test's 2,000 lines in a few ms), neither touched
here. `pnpm build`. e2e: `overview.spec.ts`, `hive-pages.spec.ts`, `events.spec.ts`, 20 of 20.

Not verified: a real Hive run (no writer was started: the replay appends the lines a run writes);
the in-process path's delay (the replay is another process; in-process appends skip the file
watch); a disk without file events (`/mnt/c`). One wire took 2.6 s on the first replay, when each
line waited for the previous one's wire; the debug log of the third run shows no read over 34 ms,
and its cause was not found.

| # | Question | Decision | Why |
|---|---|---|---|
| 1156 | When Live's part is sent | **On its own: read in a batch of its own and sent once read, never in one change with the parts read with it** (extends 899) | On the replay its wires waited 200–300 ms for the `workspaces` read the same change started, against 50 ms alone |


## V112b — the layout, pure

**Problem.** The canvas (V112c) needs every position before it draws: the spine, each group's slot
and stations, and a route for each wire that shares no lane with another. The design's renderer
(`spikes/hive-constellation/src/cons.js`, `spine()`) measured the DOM, gave lanes in drawing order
and took the channel's height from the canvas's: 170 px at 2560 × 1360, 67 px at 1440 × 900.

Measured on V112a's real records, read by its own read (`liveService`) at every second of HV13b's
and HV12's runs and every 5 s of HV4's, the wires the canvas would draw at once:

| Run | Wires of one group in a minute, at most | Its distinct station–participant pairs | At one station | The whole canvas: wires, pairs |
|---|---|---|---|---|
| HV13b, 15 Nov (two issues, Haiku and Sonnet writers) | 10 | 8 | 4 | 16, 13 |
| HV12, 14 Nov (three groups, requests, a conflict) | 14 | 7 | 6 | 22, 13 |
| HV4, 2 Nov (one milestone, three review rounds) | 3 | 3 | 2 | 3, 3 |

A lane starts 34 px from a group's edge (its chip is in the first 34 px) and ends 16 px above the
region labels. `cons.js`'s 67 px at 1440 holds one lane at the proofs' 18 px apart, three at 8 px;
one group's burst needs eight.

**Goal**: `packages/viewer/src/live/live-layout.ts`, a pure function from the groups and the wires
to plain data (positions, sizes, paths) that V112c hands to React Flow as fixed positions, with no
dagre and no DOM. The same input gives the same picture; a group or a wire arriving moves nothing
already drawn; no two routes share a lane.

### Which groups (`live/live-groups.ts`)

- `liveGroups(workspaces, reviews, hive, now)`: the Hive workspaces of the sidenav's In flight and
  Stopped (`hiveGroups`), so Live and the sidenav agree; and each issue of the queue taken,
  starting or held with no workspace yet, a forming group keyed `#<n>`. In start order (a
  workspace's `created`, an issue's `labelledAt`).
- Each says whether it has a request (a fifth station, as proof 07) and whether it gets a tether
  to Hive: in-flight groups only (the proofs draw none for forming and stopped groups).
- V112e passes landed groups for their 30 s; nothing here depends on it.

### The layout (`live/live-layout.ts`)

`liveLayout(input, kept?)` returns the picture and `kept`, which the next call takes back: a slot
that stays put when another group leaves needs memory, so the last layout's `kept` is an input.
The same input and `kept` give the same picture; with no `kept`, slots are given in start order.

- **Two scales, as `cons.js`**: large above 1500 px of canvas, small at or under it. A group is
  `min(540, (width − 80 − 88) / 3)` wide and 240 high, 44 px apart (small: 380, 218, 22); the three
  columns are centred. Stations, the arc, the track and the live line at `cons.js`'s offsets.
- **The spine**: 128 px high; the nine participants of `LIVE_SHARED` in three regions under the
  three columns, each a sixth, a half and five sixths of its column; the bus through their discs.
  The viewer lists the regions typed against `LiveShared` (no runtime import from core); a test
  checks the order against core's.
- **Channels**: 170 px at large, 98 at small, whatever the canvas's height: the height places
  nothing, V112c fits the view. Lanes 12 px apart at large (11 a channel), 8 at small (7).
- **Slots**: 1–3 above the spine, 4–6 below, 7–9 a third row below those (the canvas pans), and so
  on. A slot is kept by the group's key while it lives; a new group takes the first free slot, top
  row first. A forming group's slot and lanes go to its workspace when its branch is made (the
  workspace's `issue`).
- **Routes**: one per pair of ends, a group's station and a participant or two participants; every
  wire between them travels it (its own pulse, the newest's chip). Down from a port on the group's
  edge facing the spine, under its station, to a lane, along, into the participant. Neighbours on
  the spine talk along the bus; other participants over a lane just above the region labels. A
  third row's routes climb the gap beside their group on lanes of their own. Corners cut at 45°
  (`cons.js`'s `chamfer`). A group with no route gets a dotted tether to Hive.
- **Room is kept**: each route keeps its port, its lanes and where it arrives at a participant.
  A new route takes the first free, ports and arrivals on the side it heads to, lanes from the
  group's edge (from the spine's for lifts and tethers). When a channel is full, it takes the place
  of the oldest route there that holds nothing; that one is not drawn while its wires live.
- **Out**: the spine (participants, discs and ends, the bus, region labels), each group (slot, box,
  tab, stations relative to it, the track, the round's arc and its chip), each route (points, the
  SVG path, its length, port, chip anchor, both ends with their angles, its wires' ids), tethers,
  the bounds, and the wires left out with why (no group drawn, no room).
- **Where it runs**: on the main thread, as the Monitor's treemap, if 9 groups at the measured
  peak cost under 2 ms (p95); never on a pick or a hover, which change classes only.

**Found in V112a's part, left alone**: an issue not yet classified that waits its turn gets an
`issues → write` wire, to a group that does not exist (`live-wires.ts` gives every wait but a
pause's or `cannot` those ends). The layout leaves it out; `issues → classifier` would draw it.

### Verification (V112b)

1. **Tests first** (`test/live-groups.test.ts`, `test/live-layout.test.ts`), red before: the same
   input gives the same picture, and the same in another order; one to nine groups in slots 1–9,
   no boxes overlapping, each station inside its group; a group arriving or leaving moves no other
   group, station or route; a forming `#14` takes the first free slot and its workspace keeps it
   and its lanes; a new wire moves no route; a full channel drops the oldest route holding nothing;
   at the canvases of the 2560 and 1440 windows the slots' and participants' x, the groups' widths
   and the stations' x equal `cons.js`'s for proofs 03, 03b, 16 and 16b, read by rendering the
   spike in Chromium, in the same slot order.
2. **Real records**: V112a's real-records test writes its six moments' parts to
   `packages/viewer/test/fixtures/live/` (file snapshots); laid out at both canvases, no two routes
   have parallel segments closer than a lane over the same span, none crosses a group or a
   participant's disc, every corner is 45°, every wire drawn or listed with why.
3. **The runs replayed** (measured, not committed): every second of HV13b and HV12, every 5 s of
   HV4, each moment laid out with the last one's `kept`, at both canvases: overlaps (0), routes
   left out for room, lanes used at most, a route's lane never changed while it lives.
4. **Cost**: 1, 6 and 9 groups at the measured peak (8 routes a group, 3 on the spine) and
   typical (2 a group), with and without `kept`; median and p95 of 1,000 runs.
5. `pnpm check`, `pnpm build`. Nothing is drawn before V112c: no e2e, no screenshot.

**Risks**

| Risk | Mitigation |
|---|---|
| Nine busy groups at 1440 fill the channels | The oldest route holding nothing gives way; the replay and a nine-group test count how often |
| Several routes at one station put their chips on one another | V112c packs a group's chips along its edge: it knows their words' width |
| A group's stations spread again when its request opens (four to five, proof 07) | Only that group's stations and ports move, once; no lane moves |
| A reload gives slots again in start order | V112c may keep `kept` in the tab's session |

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1159 | Where Live's layout runs | **On the main thread, on each `hive` or `workspaces` change and on a resize; never on a pick or a hover** | As the Monitor's treemap: a few ms at most (measured in V112b's results) |
| 1160 | How a group keeps its slot | **By its key (its branch, `#<issue>` while it forms), in the last layout's `kept`, an input of the layout; first free slot, top row first; a forming group's slot and lanes go to its workspace; past six, rows below** | A group leaving must move no other: the layout needs what it gave before |
| 1161 | What a lane carries | **One route per pair of ends, a station and a participant or two participants; every wire between them travels it** (narrows the brief's "each wire's lane") | 14 wires of one group in a minute are 7 pairs (HV12); two traces joining the same two points say nothing more |
| 1162 | How high a channel is | **170 px at large, 98 at small, lanes 12 and 6 px apart (11 and 9); below the spine the tab's 12 px more; the canvas's height places nothing** (replaces `cons.js`'s channel from the height) | 69 px at 1440 × 900 holds 1–3 lanes, a group's burst 8; with lanes 8 px apart six groups at the canvas's peak left 5 of 45 wires out at 1440, at 6 none |
| 1163 | When a channel is full | **A new route takes the place of the oldest route in its way that holds nothing (of the 8 oldest competing with it for a channel, a station or a participant's side); that one is not drawn while its wires live** | The newest message shows; what holds is never hidden; trying every route cost 113 ms for nine bursting groups |
| 1164 | Which groups Live draws | **The sidenav's In flight and Stopped Hive workspaces, and the queue's issues taken, starting or held with no workspace; a tether only for those in flight** | Live and the sidenav agree; the proofs |

## As built (V112b)

- **The channel at 1440** (decision 1162): 98 px as planned, but lanes 6 px apart, nine of them,
  not 8 px apart. The plan's seven lanes left out a push of HV12's 13:11:45; 106 px at 8 px apart
  (eight lanes) drew it, but left 5 of 45 wires out for six groups at the canvas's measured peak,
  which nine lanes 6 px apart draw. At 1440 × 900 the two rows and the spine are 772 px high, the
  canvas 754: V112c fits them (0.98) or pans.
- **Below the spine a channel is 12 px taller** (182 px at 2560, 110 at 1440): a route leaves a
  group there over its branch tab, so its chip is 31 px out, not 19, and the channel keeps as many
  lanes as the one above. `cons.js` drew no route from under a tab.
- **A participant takes as many arrivals as its box holds**: 11 a side at 2560 (8 px apart), 9 at
  1440 (6 px apart), not 6. Hive talks with every group: nine groups with two wires each lost 2 to
  3 routes at its arrivals.
- **Ports from the outermost inward**, 6 px apart, three a side, then the station's other side: a
  station's routes nest instead of crossing under it (each older one had the inner port and the
  lane nearer the group, so every newer drop crossed it). The other side also lets a request opened
  right over GitHub in (HV12's #8 at 13:03:35 pushed its own push out for 45 s).
- **A third row climbs the nearer of two gaps** to its participant, along its own row's channel:
  the channel under the spine, which the row below the spine uses too, carries only the last
  stretch (nine busy groups: 36 of 36 routes at 2560, 29 at 1440, against 35 and 25 by the gap
  beside the group). Distances are compared to half a pixel: Hive is midway between the two gaps
  beside its column, and floating-point noise sent every third-row route up one of them.
- **A route finding no room tries the 8 oldest routes that compete with it** (its channel, its
  station, its participant's side), and each tries two arrivals: from nothing, nine groups at a
  group's burst took 113 ms, now 9 ms (median, 2560).
- **Which groups**: `liveGroups` gives the workspaces in the order they started, then the forming
  issues in the queue's order: a forming group's queue entry has only its label's time, which put
  #14 before #13 at HV13b's 15:17:24 (proof 04 has #13 first). The layout gives slots in the
  array's order.
- **A forming group's wires** reach it by issue; a wire naming a branch not drawn, or an issue
  whose group is drawn under its branch, finds that group. An issue not yet classified that waits
  its turn has an `issues → write` wire and no group (V112a's ends): left out, `no-group`.
- **Fixtures**: V112a's real-records test writes its six moments' parts to
  `packages/viewer/test/fixtures/live/` (file snapshots), so a change to the wires shows up in the
  viewer's tests' input.

**Results.**

Against the design (`cons.js` rendered in Chromium at the proofs' windows: canvases of 1828 × 1214
and 1156 × 754): the slots' x, the groups' widths (540; 357.33), the stations' x (60, 200, 340,
480; 54, 137.11, 220.22, 303.33), the participants' x and widths (172; 111.11), the spine's
height, the bus and the region labels are the same; proofs 03, 03b, 16 and 16b's groups take
slots 1–4 and 1–6 in the same order. The rows' distance to the spine is 170 px at 2560, as in the
proofs, and 98 at 1440 (69 in proof 16); below the spine 12 px more.

V112a's real records replayed (every second of HV13b, 131 moments, and HV12, 1,311; every 5 s of
HV4, 3,463), each moment laid out with the last one's `kept`:

| Run | Canvas | Routes at once, most | Lanes in use, most | Two routes in one lane | A slot or a living route moved | Wires left out for room |
|---|---|---|---|---|---|---|
| HV13b | 2560 | 13 | 11 of 11 | 0 | 0 | 0 |
| HV13b | 1440 | 12 | 9 of 9 | 0 | 0 | 1, for 2 s: #13's turn end, 30 s after #13 landed |
| HV12 | 2560 | 14 | 10 | 0 | 0 | 0 |
| HV12 | 1440 | 14 | 9 | 0 | 0 | 1, for 1 s: #2's push, 30 s after #2 landed |
| HV4 | both | 3 | 3 | 0 | 0 | 0 |

Wires whose group is not drawn: a landed group leaves after 30 s and its wires live 60 s (113
wire-moments in HV13b, 256 in HV12); nothing else.

The cost, `node --experimental-strip-types` on this machine, median / p95 of 1,000 runs, every
group at once at a group's measured burst (14 wires over 8 pairs of ends), at the canvas's measured
peak (7 a group over 5) and at a typical load (2), plus 3 wires on the spine; from nothing, and
with the last layout's `kept` and one wire more:

| Canvas | Load | Groups | Wires | Routes drawn | Wires left out | From nothing, ms | With `kept`, ms |
|---|---|---|---|---|---|---|---|
| 2560 | typical | 1 / 6 / 9 | 5 / 15 / 21 | 5 / 15 / 21 | 0 | 0.02 / 0.08 / 0.26 (p95 0.38) | 0.03 / 0.09 / 0.16 (p95 0.24) |
| 2560 | peak | 1 / 6 / 9 | 10 / 45 / 66 | 8 / 33 / 45 | 0 / 0 / 4 | 0.04 / 0.22 / 1.96 (p95 2.48) | 0.04 / 0.19 / 0.35 (p95 0.48) |
| 2560 | burst | 1 / 6 / 9 | 17 / 87 / 129 | 11 / 47 / 62 | 0 / 12 / 29 | 0.06 / 0.70 / 8.70 (p95 10.7) | 0.07 / 0.45 / 0.69 (p95 0.99) |
| 1440 | typical | 1 / 6 / 9 | 5 / 15 / 21 | 5 / 15 / 21 | 0 | 0.02 / 0.08 / 0.26 (p95 0.39) | 0.03 / 0.09 / 0.15 (p95 0.22) |
| 1440 | peak | 1 / 6 / 9 | 10 / 45 / 66 | 8 / 33 / 40 | 0 / 0 / 12 | 0.04 / 0.23 / 5.84 (p95 8.22) | 0.04 / 0.26 / 0.41 (p95 0.73) |
| 1440 | burst | 1 / 6 / 9 | 17 / 87 / 129 | 11 / 42 / 51 | 0 / 17 / 46 | 0.07 / 1.05 / 10.8 (p95 14.3) | 0.07 / 0.45 / 0.62 (p95 1.02) |

So the layout runs on the main thread (decision 1159): a change of the parts costs under 1 ms
(p95) at any load; from nothing, when the page opens or the scale changes, 2.5 ms (p95) for nine
groups at the measured peak at 2560, 8 ms at 1440. A worker would add a frame of latency and a
pending state for none of it.

Tests: `live-groups.test.ts` 5, `live-layout.test.ts` 23 (the spine and stations against core's
order and `cons.js`'s numbers at both windows; one to nine groups; a group arriving and leaving; a
forming group handing its slot and lanes over; the same picture for the same input and `kept`; a
route a pair of ends; the bus and the lifts; tethers; a wire arriving, joining a route, ending,
and a request spreading its group to five stations; a full channel; a station's other side; a wire
with no group; a third row; V112a's six real moments at both scales, every wire drawn, none sharing
a lane, none through a group or a disc, every corner at 45°; a route's lane from one moment to the
next), each red before (the full channel's and the other side's against the code before them);
`live-wires-real.test.ts` 6 more (the fixtures). `pnpm check`: 4,197 of 4,197; `pnpm build`.

Not verified: nothing is drawn yet (V112c), so no screenshot against the proofs; the layout's
output was drawn as plain SVG at four moments and looked at (not committed). A route's chip
packing along a group's edge is V112c's: several routes at one station put their chips' anchors
6 px apart. The cost on another machine.

## V112c — the canvas

**Problem.** Measured on `main` at `3cd393e`, V112b's layout run on V112a's six real moments:

- **Nothing draws the `hive` part**: no component of the viewer reads it, and V112b's layout is
  plain data.
- **The chips do not fit their groups**: at HV13b's 15:17:37, #13 has 8 routes leaving its edge,
  four of them at Write, their chips' anchors at x 45, 63, 69 and 75 of a 540 px group. Their words
  at the 13 px caption size need about 1,662 px (Geist's measured advances, `map-labels.ts`); as
  icons alone, 220. At HV12's 13:11:45 the two groups have 7 and 6 chips, from 19 wires; proof 11
  drew 3.
- **At 1440 the rows do not fit**: the two rows and the spine, tabs included, are 784 px high (12
  to 796); the spike's canvas is 754 px: 0.96 fits them.
- **A reload gives slots again in start order**: nothing keeps the last layout's `kept`.

**Goal**: React Flow draws V112b's layout at its positions (no dagre): the groups as parent nodes
and their stations as child nodes, the spine's nine participants as nodes, and one node for the bus,
its arrows and the region labels; the wires as one custom edge, `live`, that draws a route's path
(the chamfered trace, a pad at the port, an arrow at the receiver, the chip at the group's end; a
tether dotted). Wires age by the page's clock; each wire pulses once; reduced motion stops the pulse
and the breathing ring.

### Design

- **The page, before V112e**: `/live` (`shell/pages.ts`), with no sidenav entry and no key: a
  `PageHead` "Live" (no figures yet) and the canvas card, its foot the legend and the zoom (−, the
  zoom, +, fit).
- **The data**: `useLive` reads the `hive` part from the stream; `workspaces`, `reviews`, `merges`
  and `nucleus` are `useWorkspaces`'. With no `hive` part (`?poll`, an older `symbiote view`) the
  canvas draws the groups and their tethers, no wire. The layout runs on a part's change, a resize
  and a wire gone by the clock; never on the clock's tick or a hover (1159).
- **What a node says** (`live-words.ts`, pure), only what the stream's parts carry: a group's tab
  (its branch, "from #n"), its title and state (`hiveRowWords`), the round's chip and pips (rounds
  before it red, this one by its state), the stations' states (`hiveSteps`) and facts (`hive.check`,
  `review`, `pushed`, `landing`, `request`, the merge queue), the line of who acts now (`hive.live`:
  the check's step, the reviewer's last call; else the writer's `activity`). A participant's lines:
  the watch, the queue and the limits from `hive`; the merge queue from `merges`; Alpha Ceph from
  `nucleus`; Hive on or off and its groups. What no part carries (`main`'s tip, the day's counts)
  is left out. Forming, landed and stopped groups and Hive off look as V112e makes them: until then
  a stopped group shows `hiveSteps`' red station, a forming one is drawn as any group.
- **Age** (`live-age.ts`, pure): bright under 30 s after its `at` (a wire said a little in the
  future, a skewed clock, too), faded until 60 s, then gone, but a hold, always bright. A route shows
  its newest wire's tone, brightness and arrow. The classes change on a timer set for the next
  boundary; only the chips' ages ("10 s", "1:15") tick every second.
- **Pulse and ring**: the pulse is a dot drawn by `stroke-dasharray` with a round cap along the
  route's path, moved by `stroke-dashoffset` from the wire's `from` to its `to`, once per wire `id`,
  at 260 px/s and 0.9 s at least (`cons.js`): CSS, so `prefers-reduced-motion` stops it with no
  script. The acting station's ring breathes (2.4 s, transform and opacity); reduced motion holds
  it still, as the proofs draw it.
- **Chips** (`live-chips.ts`, pure; V112b's first note): one row along a group's edge facing the
  spine, in its ports' order; each as near its port as the others let it, 4 px apart, within the
  group's width and half the gap beside it. When the row overflows, chips fold to their icon (their
  words in a tooltip): the faded ones first, holds last; the newest keeps its words. Their widths
  from Geist's measured advances at the text size the person set, so the packing stays pure; an e2e
  test compares them with Chromium's. The spine's chips pack the same way in a row of their own.
- **The first view** (fit or pan): fits the layout's bounds, which always hold both rows (a group
  arriving below moves nothing), at most 100 %, and never under the zoom that draws 13 px captions
  under 12 px (0.92): under it, the view pans from the top. 2560: 100 %, centred; 1440: 0.96, the
  rows and the spine whole, captions at 12.5 px. Fitted again on a resize, a change of scale and
  the fit button, never on a part's change; a third row by panning.
- **`kept` across a reload**: in the tab's session (blocked storage tolerated), with its scale; on
  a change of scale only the slots go on, the routes are laid out afresh, as at a first load at
  that width.
- **No change to the `hive` part or the routing**: drawing has shown nothing wrong in either yet;
  if it does, it is recorded here with the moment that shows it.

### Files (V112c)

| File | What |
|---|---|
| `packages/viewer/src/live/live-age.ts`, `live-chips.ts`, `live-words.ts`, `live-flow.ts` | Pure: phases, the chips' rows, the nodes' words, the layout as React Flow's nodes and edges (stable ids, parents first) |
| `packages/viewer/src/live/LivePage.tsx`, `LiveCanvas.tsx`, `LiveNodes.tsx`, `LiveWire.tsx`, `useLive.ts`, `Live.css` | The page, the canvas, the nodes, the edge, the reader, the styles (in `styles.css`'s list) |
| `packages/viewer/src/shell/pages.ts`, `Shell.tsx` | `/live` |
| `packages/viewer/test/live-age.test.ts`, `live-chips.test.ts`, `live-words.test.ts`, `live-flow.test.ts` | Tests first |
| `packages/viewer/e2e/live.spec.ts`, `e2e/live-data.ts` | The six moments served through `page.route` |

### Verification (V112c)

1. **Tests first**, red before: `live-age` with a pinned clock (0, 29.9, 30, 59.9 and 60 s; a hold
   at 10 minutes; a skewed clock; the next boundary); `live-chips` (no overlap, the ports' order,
   inside its row, the fold's order, the newest's words; the six moments at both scales);
   `live-words` per state (writing, checking 2/4, reviewing, queued, merging, waiting for your
   merge, paused, a conflict sent back to the writer; participants on and off); `live-flow` (the
   same input, the same nodes and edges; a phase change touches only the edges' data).
2. **e2e** (`live.spec.ts`): a real `symbiote view` (`serveWorkspaces`), `/api/events` answered by
   `page.route` with a `state` holding the moment's parts, the page's clock pinned at the moment.
   The `hive` part is V112a's fixture; the `workspaces` are written from the records (step, round,
   check, review, landing at that time; each field citing its record). Each moment at 2560 × 1360
   and 1440 × 900: every group, station and participant, one trace a route, no two chips
   overlapping, no page error. Age: 30 s on, faded; 60 s on, gone, a hold kept. A second `state`
   with one wire more: its pulse runs once. `reducedMotion: 'reduce'`: no animation on a pulse or a
   ring, the ring drawn still.
3. **Side by side with the proofs**, both scales, dark: HV13b 15:17:24 with proof 04, 15:17:37
   with 10; HV12 13:02:40 with 05, 13:11:45 with 11; HV4 08:22:51 with 03's HV4 group, 08:48:30
   with 06; the 1440 shots also beside 16 and 16b (the only 1440 proofs), for the scale's sizes. On
   one review page, each difference named: the proofs drew a few wires where the parts have them
   all, V112d's card, V112e's forming, landed and stopped looks.
4. **Cost** on the busiest real moment (HV12 13:11:45) and on nine groups at V112b's measured peak,
   both scales, 10 rounds (median, p95): first paint (navigation to the canvas drawn), a frame's
   main-thread time while pulses and rings run (long animation frames, frame intervals), a `hive`
   change (layout and commit), the second's tick.
5. `pnpm check`, `pnpm build`, `pnpm test:e2e`.

**Risks**

| Risk | Mitigation |
|---|---|
| At a busy group most chips show only their icon | The newest message and every hold keep their words; a folded chip's words in its tooltip; folds counted on the moments and the replay |
| A chip moved from its port is no longer on its wire | Chips keep their wires' order and tone; the largest offset measured |
| A pulse paints its path again each frame | Only new wires pulse, once; frames measured |
| React Flow checks every edge on each frame of a pan (V8c) | About 60 routes at most; frames measured |
| The written workspaces drift from the records | Each field cites its record |
| The viewer's canvas at 1440 is not the spike's 754 px | The fit's rule does not depend on it; the height measured |

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1165 | How a wire ages | **Bright for 30 s after its `at`, faded until 60 s, then gone; a hold always bright; by the page's clock. A route shows its newest wire. A wire gone by the clock lays the canvas out again** (extends 1159) | The part is read on a trigger: a message may stay in it past its minute (1145) |
| 1166 | When a wire pulses | **Once per `id`, when the page first draws it while open; the wires already there at the first paint do not pulse; never under reduced motion** | The page shows a state, not a replay: opening Live after a burst would start a dozen pulses at once |
| 1167 | A group's chips *(superseded by 1280 of V119)* | **One row along the edge facing the spine, in its ports' order, packed; the newest and the holds keep their words, then the others by age while there is room; the rest their icon, their words in a tooltip** | 8 chips at #13's edge need 1,662 px of a 540 px group; icons alone 220 |
| 1168 | The first view | **At 100 %: both rows and the spine centred when they fit, from the top when they do not (at 1440 × 900 a group below the spine shows all but its last 30 px until panned); set again on a resize, a change of scale or the fit button only** (as built: the plan fitted them, at most 100 % and never under 0.92) | Fitted at 0.96, Chromium set the scaled letters unevenly ("con flict", V37's trap), and the text was smaller than the person set it |
| 1169 | `kept` across a reload | **In the tab's session, with its scale; a change of scale keeps the slots only** | A reload must move no group; another scale moves everything anyway |
| 1170 | How the canvas is opened before V112e *(superseded by 1178 of V112)* | **`/live`, no sidenav entry, no key; e2e and the shots serve each moment through `page.route` on `/api/events`, the page's clock pinned** | The sidenav entry is V112e's; the real records give the moments, not a running Hive |
| 1171 | What a node says | **Only what the stream's parts carry, through `live-words.ts`; nothing read for Live alone** | The details card (V112d) reads the rest |

**Not in V112c**: picks, the details card, the hover card and the jumps (V112d); the sidenav
entry and every key, `f` and zoom's too; the head's figures; forming, landed, stopped and Hive off's
looks; the narrow window, the light theme; `page-frame` and `targets` (V112e).

**Order**: the pure modules and their tests; the page, the nodes and the edge (`symbiote-style`);
the e2e harness and spec; the shots against the proofs, fixing what differs; the measurements; the
docs.

## As built (V112c)

- **The first view stays at 100 %** (decision 1168, changed from the plan): fitted at 0.96 at
  1440 × 900, Chromium set the scaled letters unevenly ("con flict", "Son net": V37's trap), and the
  canvas's text was smaller than the person set it. The view centres both rows and the spine when
  they fit (2560) and starts at the top when they do not; at 1440 a group below the spine shows all
  but its last 30 px until the canvas is panned. The fit button sets the same view.
- **A landed group is drawn for 30 s** (decision 1172, new; extends 1164): `liveGroups` adds the
  sidenav's Landed today rows whose landing ended in the last 30 s, with no tether. Without them
  HV13b's 15:17:37 and HV12's 13:11:45, whose wires are mostly the landed group's, drew next to
  nothing. Their look (a green edge, folding into `main`) stays V112e's.
- **The canvas waits for its parts**: the workspace list, and the `hive` part when the page has a
  stream. A layout of no group, before they came, gave away the slots the tab keeps (1169): the
  reload spec found it.
- **Modifiers are data attributes** (`data-state`, `data-tone`, `data-phase`…): class names are
  global, and `.check`, `.review`, `.hive` and `.main` are other pages' classes. The Check
  station's hexagon drew 13 px wide and Review's name 0 px high before.
- **The page's type scale on the canvas**: every React Flow gets the review graph's smaller one
  (`.react-flow` in `base.css`, decision 438); `.live-flow` inherits the page's back, which the
  proofs draw and the chips' widths are measured at.
- **The region labels are a node over the wires**: at 1440 the wires arriving at the merge queue
  from the left crossed "Landing", and the spine's node is under the wires (its bus must be: the
  neighbours' wires run along it).
- **The marks' sizes are the layout's**: the discs, hexagons and ring as `--live-*` sizes on
  `.live-flow` (the density guard of `tokens.test.ts` takes 28–56 px heights for controls); the
  foot is a bar (`--height-top`), the line of who acts now `--height-tall`.
- **What ticks, ticks alone**: a running check's and review's clocks, a chip's age and the watch's
  next read count on in their own components from a `since` or `next` the words give, so the
  words, the nodes and the layout do not change each second. The wires' phases change on a timer
  set for the next boundary (`nextPhaseIn`).
- **Chips' widths** come from Geist's advances measured in Chromium at 12, 13 and 14 px, weight 500
  (a span of 20 of each character; a 31-character string drawn 200 px, summed 201), and the age's
  tabular figures at weight 400. The e2e test checks that no chip's words are cut by a width the
  row did not give them.
- **e2e serves a moment through a stand-in for the page's `EventSource`**, not a routed
  `/api/events`: a routed answer ends, and the sidenav then says the stream was lost. The stand-in
  keeps the latest parts in the tab, so a reload is told the state as it is, as the server does.
- **Words**: a check under a second says "0.16 s" as the design does; the issue queue says an
  issue "starts" while it starts; Hive counts the groups with a workspace and those forming apart.
- **No change to the `hive` part or the routing**: drawing showed nothing wrong in either.

**Results.**

The six real moments at 2560 × 1360 and 1440 × 900, beside the proofs they match: the review page
<https://claude.ai/artifact/BFShyXkp91CZJi8nUzVdx9> (private to its owner until shared). What
matches: the groups' slots and stations, the round and its pips, who acts and the ring, the
person's turn violet (HV12 13:02:40's two requests), the pause cyan, the conflict told by the queue
to Hive and Hive's `hive.land` to the writer, the stop after three rounds. What differs: the proofs
drew 1–4 wires a moment by hand, the records hold 2–19; forming, landed and stopped groups are
drawn as any group (V112e); no details card (V112d); Limits has no usage line where the records
hold no copy.

The chips (decision 1167), over the six moments at both scales: 78 chips, 46 folded to their icon,
2 cut; 41 sit on their own wire, and a chip moved along its row is at most 238 px from its port
(HV12 13:11:45 at 2560, `fix/8`'s pause beside its start at 13:02:40: 225). The wires keep their
order and tone along the row; a chip far from its wire is the first thing to look at in V112d (a
hover lighting its wire).

The cost, the built viewer on this machine, 10 rounds (median / p95), each moment shifted to the
real clock (a fake one would fake the timers measured):

| Moment | Window | First paint, ms | A part's change, ms of script | 5 s of pulses (one each 400 ms) and rings |
|---|---|---|---|---|
| HV12 13:11:45 (19 wires, 14 routes, 21 nodes) | 2560 | 137 / 147 | 5.7 / 12.1 | 301 frames, 1.34 ms of main thread a frame, no long frame |
| HV12 13:11:45 | 1440 | 141 / 153 | 5.5 / 6.2 | 300 frames, 1.48 ms, none |
| Nine groups at V112b's peak (66 wires, 43 routes, 56 nodes) | 2560 | 162 / 178 | 9.3 / 11.4 | 300 frames, 2.81 ms, none |
| Nine groups at V112b's peak (40 routes) | 1440 | 175 / 181 | 9.6 / 13.0 | 300 frames, 2.80 ms, none |

First paint is from navigation to the frame that draws every group and a chip; that frame's own
script is 40–47 ms for nine groups (the stream's first state rendering the canvas), its style and
layout 12–15 ms. A frame's interval stayed 16.7 ms (p95 16.8, max 16.8) throughout.

Tests: `live-age.test.ts` 10, `live-chips.test.ts` 10, `live-words.test.ts` 14, `live-flow.test.ts`
18, `live-view.test.ts` 4, `live-groups.test.ts` 1 more (a landed group's 30 s), `pages.test.ts` 1
more, `server.test.ts` 1 more and the routes' snapshots (`/live`), each red first; e2e
`live.spec.ts` 10: the six moments at both windows (their groups in slot order, a chip a station's
route, no two chips overlapping, no words cut short, 100 %), a wire's age with the page's clock, a
hold, one pulse a wire, reduced motion (the ring drawn and still, no pulse animated), a reload's
slots. `pnpm check`: 4,245 of 4,245; `pnpm build`; `pnpm test:e2e`: 516 of 516 and the nexus's 32
of 32.

| # | Question | Decision | Why |
|---|---|---|---|
| 1172 | Whether a landed group is drawn | **For 30 s after its landing ended, as any group, with no tether; its look is V112e's** (extends 1164) | A landing's last minute is the landed group's wires: without it, HV13b's 15:17:37 drew #14 alone |

Not verified: a real Hive run on a live stream (the moments are real records through a stand-in
stream); the light theme, the narrow window and every state's look (V112e); chips' widths at the
compact and large text sizes in a browser (their advances are measured; the e2e runs the default);
the chips' folds over V112a's replayed runs (counted on the six moments only); the cost on another
machine.


## V112d — the details card and the jumps

**Problem.** Measured on `main` at `4aa0111`, on V112c's six real moments and the records behind
them (HV13b's in `/tmp/hv10a-reach/loc/symbiote/`, HV12's in `/tmp/hv12-real/loc/symbiote/`, this
repository's HV4 workspace):

| What | Today |
|---|---|
| A click on the canvas | Nothing: no pick, no card (`elementsSelectable` off, no handler) |
| A folded chip | 46 of 78 chips over the six moments at both windows show their icon alone: their newest wire's words in a tooltip, the route's older wires nowhere |
| A chip and its wire | 37 of 78 chips are not on their own wire, up to 238 px from its port (HV12 13:11:45) |
| What the writer did | The group's line has its last call (the `workspaces` part's `activity`). The records hold 0–182 calls before the moments: HV13b's #13 7, HV12's groups 0–5, HV4 175–182 (its activity file 576 KB, 484 lines; the answer parsed in 0.6 ms, median) |
| The writer's words for its calls | Bash's own words (`about`) on 2 of the last 5 calls at HV13b, 0 of 5 elsewhere: a call without words is its command, written short |
| What the reviewer did | The part carries its last call while it runs (`hive.live.doing`). Its log holds 9–74 lines by then: 3–34 calls, their results ("90 lines"), its words (`say`) |
| Out of Live | Nothing on the canvas opens a workspace, its Run tab, the issue or the request; a workspace's head has no way back to Live |

**Goal**: a click picks a group, a station, a participant or Hive, and the details card says what
it said last, from the records; a hover on a chip or a wire lights its route and lists its wires; a
hover on a station shows its last output; the card's jumps open the workspace's terminal and Run
tab, the issue and the request; "← Live" in the workspace's head brings the canvas back as it was.
A pick or a hover lays nothing out (1159).

### Design

- **Picks** (`live/live-pick.ts`, pure): a group's box picks the group, a station the station, a
  participant the participant; a chip or a wire picks the station it leaves (on the spine, the
  participant it starts from); the canvas's ground picks Hive, which is picked when nothing else
  is. The picked node is marked by a class on its React Flow node, the lit route by one on its
  edge: `decorateLive` gives every other node and edge back as the same object, as the review
  graph's `decorate` does, so React Flow draws only those two again.
- **Kept** (1173): the pick and the view (its `x`, `y`, zoom and the canvas's size) in the tab's
  session. Live opened again ("← Live", Back, a reload) takes both back: the pick if it is still
  drawn, else Hive; the view if the canvas has the same size, else the first view (1168).
- **The card** (`LiveCard.tsx`; its words `live/live-card.ts`, pure): 440 px beside the canvas
  when the window is 2000 px or wider, always there (Hive's card when nothing else is picked);
  narrower, it floats over the canvas's right when something other than Hive is picked, and its ×
  picks Hive. Its place never changes the canvas's size (1175).
  - A group, or one of its stations: its state and round; its title, branch, where and when it
    started, its writer's model; its jumps; "Now · the writer / the check / the reviewer / the
    landing / the request", the picked station's or the acting one's last five lines with their
    times; the loop (a row a station, which picks it); its rounds (each review's verdict, time and
    cost); its spend against the budget.
  - The writer's lines are its calls from its activity: its words, else the command written short
    (`shownCommand`), and how it ended (failed, a test summary, its time, running). The check's
    are its commands, each passed, failed, running or waiting with its time (`checkSteps`). The
    reviewer's are its log's lines: its calls, their results, its words; once its review ended,
    its verdict and summary first.
  - A forming group: its place in the issue queue in the Issues page's words, the classifier's
    runs and cost, the issue's jump.
  - A participant: its lines whole, what it said last (its wires in the part, newest first, up to
    five, with their ends and times), a jump to the page that holds it where there is one (Issues
    for the watch, the queue and the classifier; Nucleus for Alpha Ceph; Settings' Hive mode for
    Hive and Limits; Git for `main`).
  - Hive: your turn, in flight, stopped (a row a group, which picks it), and what Hive said last.
- **The reads** (1174), only for the group picked and while its card shows: its activity
  (`useTools`, `/api/workspaces/activity`), Hive's detail (`useHiveDetail`, `/api/workspaces/hive`:
  the rounds, the spend, the review's log), the review's log (`useReviewLines`, beside the Run
  tab's `useLogTail`: `/api/workspaces/hive/log`, streamed). A participant's card and Hive's read
  nothing: the parts carry their words. A hover reads nothing.
- **The hover card** (`LiveHover.tsx`; `live/live-hover.ts`, pure; 1176): a station's from what
  the parts carry (the check's commands and times, the reviewer's last call, the writer's last
  call); a chip's or a wire's lights its route (the others dimmed) and lists its wires, newest
  first, each with its ends ("Hive → Write"), its words and its age. It takes the folded chip's
  tooltip's place. A 12 px stroke under each trace, unseen, takes the pointer. The card is drawn in
  the canvas's box beside what is hovered, inside it.
- **The jumps** (1177): Terminal `/?branch=<b>&terminal&from=live`, Run tab `/?branch=<b>&run&from=live`,
  the issue `/issues?number=<n>`, its page and the request's on the forge in a new tab. The
  workspace keeps `from=live` in its address across its tabs; while it is there its head shows
  "← Live" among its actions (V72's page frame: every title at one x, as a diff's way back), which
  opens `/live` in place.
- **No layout on a pick or a hover**: neither changes the layout's input; each layout run records
  a `performance.measure('live layout')`, which the e2e test counts.
- **No change to the `hive` part, the layout or the routing** unless the card shows one wrong;
  then it is recorded here with the moment that shows it.

### Files (V112d)

| File | What |
|---|---|
| `packages/viewer/src/live/live-pick.ts`, `live-card.ts`, `live-hover.ts` | Pure: what a click picks, the marks, the kept pick and view; the card's words; the hover card's words |
| `packages/viewer/src/live/LiveCard.tsx`, `LiveHover.tsx`, `LiveCanvas.tsx`, `LiveWire.tsx`, `LivePage.tsx`, `Live.css` | The card, the hover card, the picks and hovers on the canvas, the page's two cards |
| `packages/viewer/src/workspaces/RunLog.tsx` | `useReviewLines`: a review's log, its agent's lines |
| `packages/viewer/src/workspaces/Workspace.tsx`, `WorkspaceHead.tsx`, `tab-address.ts` | `from=live` kept; "← Live" |
| `packages/viewer/test/fixtures/live/records/` | Trimmed copies of HV13b's, HV12's and HV4's activity and review logs |
| `packages/viewer/test/live-pick.test.ts`, `live-card.test.ts`, `live-hover.test.ts`, `tab-address.test.ts` | Tests first |
| `packages/viewer/e2e/live-card.spec.ts`, `e2e/live-data.ts` | The picks, the hovers, the jumps; the card's reads answered from the records, cut at the moment |

### Verification (V112d)

1. **Tests first**, red before: `live-card` per kind from the real records (writing: HV4 at
   08:22:51; reviewing: HV13b's #13 at 15:17:24; forming: #14; landed; waiting for your merge and
   paused: HV12 at 13:02:40; the queue's conflict at 13:11:45; stopped after three rounds: HV4 at
   08:48:30; Limits, the issue queue, the merge queue, Hive); `live-hover` (each station; a route's
   wires); `live-pick` (only the picked node's and the lit edge's objects change; a pick no longer
   drawn falls back to Hive; the kept pick and view, blocked storage, another size); the address
   (`from=live` kept by a tab change).
2. **Real records**: trimmed copies in `test/fixtures/live/records/` (outputs cut, as V112a's
   fixtures), read by the unit tests and answered by the e2e test cut at each moment.
3. **e2e** (`live-card.spec.ts`): picks on a group, a station, a participant and the ground, each
   card's lines from the records; a hover on a folded chip lights its route and lists its wires, a
   hover on a station shows its card; Terminal and Run tab open the right branch and tab, the issue
   the Issues page, the forge's links their URLs; "← Live" after a pan and a pick: the same pick
   and view; at 1440 the card floats; no page error.
4. **Measured**: layout runs during the picks and hovers over the six moments (expected 0); a
   pick's and a hover's script time, 10 rounds (median, p95), on HV12 13:11:45 and nine groups at
   V112b's peak, both windows; a pick to its lines drawn with HV4's 576 KB activity on a real
   `symbiote view`.
5. **Side by side with the proofs**: 03 (HV4 picked), 04 (#14 picked), 05 (Limits picked), 08
   (Hive picked), 13 (a station hovered), 14 and 15 (the jump and "← Live"), 17 (picked at 1440),
   on one review page, each difference named.
6. V112c's `live.spec.ts` passing (at 2560 the canvas is 1,796 px wide beside the card, still the
   large scale); `pnpm check`, `pnpm build`, `pnpm test:e2e`.

**Risks**

| Risk | Mitigation |
|---|---|
| Nodes that take clicks take the pointer from the pane | The e2e test pans over a group and clicks each station |
| A wire's hover stroke covers a station's foot | Clicks on stations in e2e; the stroke under the trace, the chip over it |
| A working writer's activity is read again at each call | Measured; if slow, the route answers its last calls only |
| The card's reads of a group left before they answer | Each read ends with its card (the hooks' `live` flags) |

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1173 | What a pick is, and where it is kept | **A group, a station, a participant, or Hive when nothing else is; kept with the view in the tab's session; Live opened again takes the pick if still drawn, the view if the canvas has the same size** (extends 1168, 1169) | "← Live" returns the canvas as it was; the shell's pages unmount, and the address holds nothing of Live's |
| 1174 | Where the card's words come from | **What the parts carry (1171), and three reads only for the group picked while its card shows: its activity, Hive's detail, its review's log; a participant's and Hive's cards read nothing; a hover reads nothing** | What it said last is in no part; a hover passes over many things, a read each would be a burst |
| 1175 | What a pick or a hover changes | **The picked node's and the lit edge's classes, nothing else; never the layout; the card beside the canvas at 2000 px and wider (always there), floating over it narrower: the canvas's size never changes** (extends 1159) | Clicking or marking must not move anything (the viewer's rule since V6) |
| 1176 | The hover card | **A station's last output from the parts; a chip's or a wire's route lit, the others dimmed, its wires listed newest first with their ends and ages; it replaces the folded chip's tooltip** | 46 of 78 chips folded, 37 off their wire, up to 238 px from its port |
| 1177 | The jumps and the way back | **Terminal and Run tab open the workspace with `from=live`, which its address keeps across tabs and which shows "← Live" in its head's actions; the issue on the Issues page; the forge's pages in a new tab** | The design's jumps; the page frame keeps every title at one x, as a diff's way back |

**Not in V112d**: every key and the keys' hints on the buttons (V112e); a pin on the card (the
proofs draw one; nothing says what it keeps); the writer's own sentences (its transcript: the
activity holds its calls); the day's history past the part's minute.

**Order**: the fixtures; the pure modules and their tests; the canvas's picks and hovers, the card,
the hover card; the jumps and "← Live"; the e2e test; the shots against the proofs; the
measurements; the docs.

## As built (V112d)

- **The card is `LiveDetails.tsx`**, not `LiveCard.tsx`: `.live-card` is the canvas's card since
  V112c. Its words are `live-card.ts` as planned; the participants' words moved from the page into
  `liveParticipants` (`live-words.ts`), which the card reads too.
- **What a pick shows** (decision 1174): a group's card speaks for the station picked, else the
  one acting, else its step's ("Now · the reviewer", "Last · the writer"). The writer's lines are
  its last five calls: its words for a command where it gave them (Bash's `about`), else the
  command's first line cut at 140 characters; an edit's added and removed lines; a test run's
  counts (`testCounts`); an exit code in red; "running" for its newest call while it works. The
  reviewer's are its log's: its calls and their results, its words (`say` pieces of one stream
  joined, its JSON answer left out), its installs and reruns ("fails": a defect proven); once
  its review ended, its verdict at the label's end and its summary, cut at 280 characters, above
  them. A landing that did not land ends its line in red; one that landed says so once.
- **What each read costs**: the activity is read only while the writer's lines show, the review's
  log only while the reviewer's do, Hive's detail for every group card; each group's card is
  mounted afresh (keyed by its group), so no read of another group shows. HV4's 576 KB activity,
  the largest real record, answers in 8.1 ms through a `symbiote view` (median of 21, p95 9.2) and
  parses in 0.6 ms: no route answering only the last calls was needed.
- **A participant's card**: its first line is its head (its state), the rest under its name; its
  usage as bars with the pause's threshold marked (Limits); its queue's entries, each picking its
  group (the issue queue, the merge queue); what it said in the last minute; one jump to the page
  that holds it (Issues, Nucleus, Settings' Hive mode, Git, the merge). Hive's card head is Hive's
  own mark (`StatusLabel`'s `hive`), its identity, not a state.
- **The hover card** (1176) is placed under what is hovered (a station's node, a chip's box, the
  pointer on a trace), above it where the canvas's box has no room below, always inside the box.
  The lit route is drawn over the others (a layer of its own, `zIndex` 2) and every other route
  and chip at 30 % and 40 %, by `:has()` on the canvas: only the lit edge's object changes. A
  folded chip's tooltip is gone: its hover card says more.
- **The layout count** (1175): each layout run is a `performance.measure('live layout')`, and the
  canvas's box counts them (`data-layouts`), written outside React. The e2e tests count the box:
  Playwright's clock, which they pin, fakes `performance` and keeps no entry.
- **"← Live"** (1177) is among the workspace head's actions, a ghost button that opens `/live` in
  place; the workspace's address keeps `from=live` across its tabs (`tabHref`). Live takes back the
  pick and the view the tab kept (`symbiote-live-view` in the session, beside V112c's `kept`).
- **No change to the `hive` part, the layout or the routing**: the card showed nothing wrong in
  any of them.

**Results.**

Beside the proofs (03, 04, 05, 06, 08, 10, 11, 13, 14, 15, 17), each pick, hover and jump on the real
records at V112c's moments: the review page
<https://claude.ai/artifact/S78EdHzm5sFZGTKX3s4kNj> (private to its owner until shared). What
matches: the card beside the canvas at 2560 and over it at 1440, its head, title, facts and jumps,
"Now" and its lines with their times, the loop, the rounds with their verdicts, times and costs,
the spend; a forming group's place; Limits' usage against its threshold; Hive's "wait for you";
a station's hover card; the workspace's way back to Live. What differs: the records' moments are
not the proofs' composed ones (HV4 is writing at 08:22:51, not reviewing), no key hints (V112e),
no brief or classifier reasons for a forming group, no Held / Goes on lists for Limits, no action
buttons in Hive's rows, and the writer's hover card at 08:22:51 is empty (its turn had ended 0.2 s
before; a hover reads nothing).

The cost, the built viewer on this machine, 10 rounds (median / p95), the moments shifted to the
real clock (Playwright's clock fakes `performance`):

| Moment | Window | A pick to its card drawn, ms | Its main thread, ms | A chip's hover to its route lit and its card, ms | Its main thread, ms | Layouts run |
|---|---|---|---|---|---|---|
| HV12 13:11:45 (2 groups, 14 chips) | 2560 | 20.9 / 22.3 | 6.4 / 11.3 | 25.3 / 40.7 | 3.1 / 9.7 | 0 |
| HV12 13:11:45 | 1440 | 23.2 / 25.0 | 4.1 / 10.5 | 25.7 / 42.8 | 2.9 / 8.0 | 0 |
| Nine groups at V112b's peak (43 chips) | 2560 | 35.3 / 41.2 | 9.3 / 15.9 | 27.1 / 39.3 | 4.9 / 12.3 | 0 |
| Nine groups (40 chips) | 1440 | 22.2 / 24.4 | 4.5 / 5.8 | 25.7 / 31.3 | 3.9 / 5.9 | 0 |

"To its card drawn" is from the event to the frame after the card's first section is in the page
(a frame or two at 60 Hz); the main thread is CDP's script, style and layout time over it. A
hover's card measures its own box before it is placed: one more render.

Tests: `live-card.test.ts` 18, `live-hover.test.ts` 6, `live-pick.test.ts` 7, `tab-address.test.ts`
2 more, each red first but the cut of a long command (written with it); e2e `live-card.spec.ts` 8:
picks on a group, a station, a loop's row, a forming group, a participant and the ground with
their lines from the records; a folded chip's and a trace's hover; a station's; the jumps, the
address kept across the workspace's tabs, "← Live" after a pan and a pick (the same pick and
view); a request's jump; three rounds; the floating card at 1440 (the canvas's box unchanged);
and every pick and hover of the six moments, 150, with no layout. `live.spec.ts`'s 10 unchanged.
`pnpm check`: 4,278 of 4,278; `pnpm build`. `pnpm test:e2e`: the viewer's 522 of 524 at first —
this spec's folded-chip test read the chips before the edges drew them (it waits for them now: 24
of 24 over three repeats), and `settings.spec.ts`'s advisor saves, a known flake not touched here
(5 of 5 alone) —, then 524 of 524; the nexus's 32 of 32.

| # | Question | Decision | Why |
|---|---|---|---|
| 1173 | What a pick is, and where it is kept | **A group, a station, a participant, or Hive when nothing else is; kept with the view in the tab's session; Live opened again takes the pick if still drawn (a station gone gives its group), the view if the canvas has the same size** (extends 1168, 1169) | "← Live" returns the canvas as it was; the shell's pages unmount, and the address holds nothing of Live's |
| 1174 | Where the card's words come from | **What the parts carry (1171), and three reads for the group picked while its card shows: its activity while the writer's lines show, its review's log while the reviewer's do, Hive's detail; a participant's and Hive's cards read nothing; a hover reads nothing** | What it said last is in no part; HV4's 576 KB activity reads in 8 ms; a hover passes over many things |
| 1175 | What a pick or a hover changes | **The picked nodes' and the lit edge's objects, nothing else; never the layout; the card beside the canvas in a window 2000 px and wider (always there), floating over it narrower: the canvas's size never changes** (extends 1159) | Measured: 0 layouts over every pick and hover of the six moments; a pick 4–9 ms of main thread |
| 1176 | The hover card | **A station's last output from the parts; a chip's or a trace's route lit and drawn over the others, which dim, its wires listed newest first with their ends; it replaces the folded chip's tooltip** | 46 of 78 chips folded, 37 off their wire, up to 238 px from its port |
| 1177 | The jumps and the way back | **Terminal and Run tab open the workspace with `from=live`, kept across its tabs, which shows "← Live" among its head's actions; the issue on the Issues page; its page and the request on the forge in a new tab** | The design's jumps; the page frame keeps every title at one x, as a diff's way back |

Not verified: a real Hive run on a live stream (the moments are real records through a stand-in
stream, the card's reads routed from the same records); a running agent's terminal behind the
Terminal jump (the e2e harness has no agent for these records: the workspace opens on its
thread); the light theme and the narrow window (V112e); the cost on another machine.

## V112e — the page and the rest

**Problem.** Measured on `main` at `e3b479b`: V112c's six real moments served through the
stand-in stream, in Hive mode, at 2560 × 1360, 1440 × 900, 1024 × 768 and 800 × 900, dark and
light, and HV4's 08:22:51 with Hive off (a measuring spec, not committed):

| What | Today |
|---|---|
| Finding Live | No sidenav entry, no key: `/live` typed (decision 1170) |
| Its head | "Live" alone: no line, no figure, no action |
| A forming group (#14 at HV13b 15:17:24) | Drawn as any group: a solid card and its shadow; no rule in `Live.css` reads `data-forming` |
| A landed group (#13 at 15:17:37, #2 at HV12 13:11:45) | Drawn as any group. It leaves when the page's clock next moves, a part's change or a wire's phase: its 30 s set no timer |
| A stopped group (HV4 08:48:30) | Only its status label red; its edge, ground and line as any group's ("Hive · 3 of 3 rounds") |
| Hive off | Write still amber and its line "Writer · Hive off" with the agent's spinner; Hive's hexagon crimson; a tether drawn; "Alpha Ceph" on the spine; the card "1 in flight"; no Turn on Hive |
| A canvas under 984 px | The first view centres a layout wider than it: at 1024 × 768 (the sidenav open) slot 1's first 102 px are cut, at 800 × 900 84 px; at 800 the foot's fit button is cut |
| Keys | None on the page; the zoom's buttons have no key in their tips |
| The light theme | Drawn, never compared with the light proofs |
| `page-frame`, `targets` | Live is in neither spec |

**Goal**: Live is a page a person finds and uses: second in the sidenav and on `l`; its own keys,
with their hints; Hive's figures in its head; forming, landed, stopped, your turn and Hive off
each with its look, in both themes, at 2560, 1440 and a narrow window; nothing in flight said; e2e
for every state, on real records and on a real stream with the fake agent; one real Hive run on a
live stream.

### Design

- **The entry** (1178): Live is second in the sidenav, under the Overview, its hint `l` (the drawer
  and the rail too). It is listed in Hive mode, and in normal mode while a Hive workspace is open
  (paused by Hive off, proof 12). `/live` and `l` work from any page in either mode.
- **Live's keys** (1179), page keys that never take a key typed into a field:

  | Key | What it does |
  |---|---|
  | `j` `k` | The next or previous group, in slot order; the view pans to it (nothing laid out) |
  | `←` `→` | The picked group's stations, then the spine's participants |
  | `↵` | The picked group's Terminal jump |
  | `r` | Its Run tab |
  | `o` | Its issue on the Issues page |
  | `⇧O` | Its request, else its issue, on the forge |
  | `y` | The next thing that waits for you: a group, then a participant, in slot and spine order |
  | `f` | The first view (1168); `+` `−` zoom |
  | `Esc` | Pick Hive |
  | `?` | The foot's Help: every key |

  Not Tab, as the design had it: Tab is the browser's key to move the focus, and taking it would
  keep keyboard users on the canvas (WCAG 2.1.2). `↵` and `Esc` are left alone while the focus is
  on a button or a link. Hints: the card's jumps show their key, the zoom's buttons have theirs in
  their tips (`−`, `+`, `f`), and the foot lists the keys as the proofs do, shedding them as the
  canvas narrows: `j k`, `↵` and `?` at 1440 (proof 16b), `?` alone at 800, where the legend keeps
  its icons and says its words in their tips.
- **The head** (1180): its line, from what is read already or once: "Hive on since 15:13"
  (`/api/hive/state`, read on mount and on a change of mode), "lands in main through the merge
  queue" (the Overview's words), the budget, "watches the label symbiote every 30 s" (the `hive`
  part). Four figures from `hiveFigures` over the Overview's day read and the canvas's groups:
  In flight first (Paused with Hive off), Spent today last; between them the first two of Your
  turn, Stopped, Issues waiting and Landed today that are not 0, else Your turn and Landed today,
  in that order; while Hive is paused or off, Hive's state first, in place of the second. Every
  proof's head follows (01, 04, 05, 06, 10, 12; 08 draws its two in the other order). As many as
  the head has room for: four at 2560, two at 1440 (as 16b), none at 800. The action: New goal
  in Hive mode; Turn on Hive with Hive off, which asks Settings' own question (`TurnOnHive`,
  shared with Settings as `TurnOffHive` is with the Overview).
- **How each state looks** (1181), a data attribute on the group's node, nothing laid out:
  forming, a dashed outline on a translucent card (violet while the take waits for your Start);
  landed, a green edge and line, "leaves in 30 s" counting down, and it leaves at its 30 s by the
  page's clock even when no wire changes then, `main` counting it among its stars (a dot a
  landing today); stopped, a red edge and its reason on a red line; your turn, a violet edge;
  Hive off, a translucent card, the station of its step grey (not amber) and its line what Hive
  off did to it (`offWords`, Hive off's question's words). Hive on with nothing drawn: a free
  slot in slot 1 says what starts a group (proof 01).
- **Hive off** (1182) keeps the page: the spine grey (Hive's hexagon in the edge's colour, the
  intake "off", Nucleus by its name, no tether), a strip on the canvas's card ("Hive is off. Each
  group keeps its step; Turn on Hive goes on from it."; the canvas a strip shorter while Hive is
  off: its first view is set again at the change of mode, never on a pick), Hive's card "Hive is
  off" with each group paused and what Hive off did to it. No part carries when Hive was turned
  off nor what it stopped (proof 12's "What it stopped"): left out.
- **The narrow window** (1183): a canvas narrower than the layout's frame starts the first view
  at the frame's left, slot 1 whole (the view, `live-view.ts`; not the layout); the head and the
  foot shed by their width as above; the floating card is never wider than the canvas less
  24 px.
- **The `hive` part, the layout and the routing stay as they are.** Two moments show something
  wrong elsewhere: the first view on a narrow canvas (`live-view.ts`) and a landed group's 30 s
  (the page's clock, `live-age.ts`).

**What V112d left unsaid** (1184), with what is built:

| What | Built? | Why |
|---|---|---|
| A pin on the card | No | Nothing says what it keeps; the kept pick (1173) and the × keep and close |
| A forming group's brief and the classifier's reasons | Yes | Proof 04 is about it; one read, the Issues page's `/api/issues/<n>/classification`, for the picked forming group while its card shows (extends 1174) |
| Limits' Held | Yes | The part's holds from Limits, each with what it holds and since when: no read |
| Limits' Goes on | No | A restatement of the pause's rule; the canvas shows what goes on |
| Action buttons in Hive's rows; Message the writer | No | A row picks its group, whose card jumps to where the action is (its terminal, its request, the issue) |

### Files (V112e)

| File | What |
|---|---|
| `packages/viewer/src/live/live-figures.ts`, `live-keys.ts` | Pure: the head's figures and line; what each key picks or opens |
| `packages/viewer/src/live/live-age.ts`, `live-view.ts`, `live-words.ts`, `live-card.ts`, `live-flow.ts` | A landed group's leaving in the page's clock; the narrow first view; the looks' words (Hive off, a landed group's line, `main`'s stars); Hive off's and Limits' cards, a forming group's classification |
| `packages/viewer/src/live/LivePage.tsx`, `LiveCanvas.tsx`, `LiveNodes.tsx`, `LiveDetails.tsx`, `useLiveKeys.ts`, `Live.css` | The head, the keys, the looks, the strip, the hints |
| `packages/viewer/src/shell/Sidenav.tsx`, `Shell.tsx`, `pages.ts` | The entry and `l` |
| `packages/viewer/src/settings/TurnOnHive.tsx`, `HivePage.tsx` | The question, shared |
| `packages/cli/test/live-wires-real.test.ts`, `packages/cli/test/fixtures/live/` | Two more real moments: HV13b at 15:15:20 (proof 01) and this repository's Hive off of 2 November, 19:49:30 (proof 12) |
| `packages/viewer/e2e/live-page.spec.ts`, `live-run.spec.ts`, `page-frame.spec.ts`, `targets.spec.ts` | e2e |

### Verification (V112e)

1. **Tests first**, red before: the figures against each proof's head; `j`/`k`, `←`/`→` and `y`'s
   orders; a landed group's leaving with no wire; the first view on a narrow canvas; the words
   with Hive off and its spine; `main`'s stars; the entry's rule; Hive off's card, Limits' Held, a
   forming group's classification.
2. **Real records**: the two moments above, written by V112a's real-records test from trimmed
   copies (test fixtures only).
3. **e2e**: `live-page.spec.ts` on the stand-in stream (the entry in both modes, `l`, the drawer at
   800, every key, the head at each moment, each state's look: forming, landed with its 30 s and
   `main`'s star, stopped, your turn, Hive off and its question, nothing in flight; the narrow
   window); `live-run.spec.ts` with the fake agent on the real stream (New goal from Live's head,
   writing, the check's wires, Hive off and on, landed, gone at 30 s); Live in `page-frame.spec.ts`
   (1440, 1920, and 2560 with its card) and `targets.spec.ts` (three text sizes, the card
   floating); `live.spec.ts` and `live-card.spec.ts` unchanged.
4. **Shots**: forming, landed, stopped, Hive off and nothing in flight, dark and light, at 2560,
   1440 and 800 × 900, beside proofs 01, 04, 06, 10, 11, 12, 16, 16b and 17, on one review page,
   each difference named.
5. **Every page** at 1x in both themes, for uneven spacing and ugly styling: what V112e causes is
   fixed; the rest reported, each with a fix workspace suggested.
6. **A real Hive run** (the person's OK of 2026-11-17): `/tmp/hive-hv3/loc`, a path Claude Code
   still trusts, made again as a copy of HV13b's `durations` project with a local bare repository
   as `origin` (no GitHub; nothing in this checkout's `symbiote/`); this branch's `symbiote view`
   with a cache of its own; two goals, one landed, one turned off while it writes and on again;
   the writer Haiku at low, the reviewer the default (about $0.50–0.80). Measured: from each event's
   line on disk to its wire drawn, and each state's shots, on a live stream.
7. **Cost**: first paint and a part's change, against V112c's; the day read's time.
8. `pnpm check`, `pnpm build`, `pnpm test:e2e`.

**Risks**

| Risk | Mitigation |
|---|---|
| Keys taken from a focused control (`↵` on a button, arrows in the sidenav) | Left alone when the focus is on a control or in the sidenav; e2e presses each with the focus there |
| `⇧O` opens a tab from a key | A key press is a user's activation; e2e waits for the new page |
| The day read on each opening of Live | The Overview's read; timed |
| The strip changes the canvas's height | Only at a change of mode; the first view is set again then |
| The fake agent's run takes time | One spec, the clock moved past the 30 s |

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1178 | Where Live is found | **Second in the sidenav, under the Overview, its key `l`; listed in Hive mode, and in normal mode while a Hive workspace is open; `/live` and `l` in either mode** (supersedes 1170) | The design's place; a normal mode that never ran Hive has nothing for it |
| 1179 | Live's keys | **`j` `k` groups, `←` `→` stations then the spine, `↵` `r` `o` `⇧O` the picked group's jumps, `y` what waits for you, `f` `+` `−` the view, `Esc` Hive, `?` every key; Tab stays the browser's; hints on the jumps, in the zoom's tips, in the foot by its width** (narrows the design's Tab) | Taking Tab keeps keyboard users on the canvas (WCAG 2.1.2) |
| 1180 | The head | **Its line (since, lands in, budget, the label watch) and four figures: In flight and Spent today, between them the first two of Your turn, Stopped, Issues waiting and Landed today not 0 (else Your turn and Landed today), Hive's state first while paused or off; New goal, or Turn on Hive** | Every proof's head; `hiveFigures` is the Overview's |
| 1181 | How a group's state looks | **A data attribute on its node: forming dashed, landed green for its 30 s then a star of `main`'s, stopped red with its reason, your turn violet, Hive off translucent at its step; nothing laid out** (extends 1172) | The design's looks; a state never moves the layout |
| 1182 | Hive off | **The page stays: the spine grey, each group paused at its step with what Hive off did to it, a strip on the canvas's card, Hive's card, Turn on Hive asking Settings' question** | Proof 12; what turning on asks is Settings' |
| 1183 | A narrow window | **A canvas narrower than the frame starts at its left; the head's figures and the foot's hints shed by width; the floating card within the canvas** (extends 1168, 1175) | At 1024 and 800 the centred view cut slot 1 by 102 and 84 px |
| 1184 | What V112d left | **A forming group's classification read while its card shows, Limits' Held from the part; no pin, no Goes on, no actions in rows** (extends 1174) | Proof 04's point and a read that exists; the rest restates or has no meaning yet |

**Order**: the plan; the pure modules and their tests; the entry, the keys and the head; the
looks and Hive off; the narrow window; the real moments and e2e; the shots and the review page;
every page; the real run; the measurements; the docs.

## As built (V112e)

- **The keys** (decision 1179): as planned, and `←` from the spine's first participant goes back to
  the station the walk left its group from (the e2e test asked for it: the arrows had no way back).
  A key pans the least that shows what it picked, nothing laid out. The card's jumps show their
  key (`↵`, `r`, `o`, `⇧O` on the request, else on the issue's page); the foot's hints are
  `data-shown` spans shed by a container query on the canvas's card (1,300 and 900 px), and `?`
  pins the foot's `Help`. A jump by key goes through the shell's new `open(href)`, what a click on
  the jump's link does.
- **The head** (1180): `useDay`'s day read and `hiveFigures` as the Overview's; since when Hive is
  on and how it lands are read once (`/api/hive/state`, `/api/hive/landing`). **Hive's card counts
  a forming group apart** ("Forming", after In flight), as the head does: at HV13b's 15:17:24 it
  said "2 in flight" while the head said 1 (V112d's spec changed with it). Its line under the title
  is left out where it repeats it ("nothing in flight").
- **The looks** (1181): `data-look` and `data-tone` on the group's box. The forming dash is a
  `::before` layer, so a picked forming group keeps it under the picked ring (the box's outline).
  A stopped group's line names who stopped it: Budget or Sandbox by Hive's note, else the station
  it stopped at (Reviewer after three rounds of defects), else Hive; its words are the note. A
  landed group carries `leaves`, which the page's clock waits for (`nextChangeIn`). `main` says
  "N landed today" with a dot a landing, from the head's count.
- **Hive off** (1182): no tether (`liveGroups` gives none to a group Hive turned off); Nucleus with
  its own mark and its state; Limits "off" and its budget; the forge "not read". Hive's card lists
  each group paused and its step. `TurnOnHive` is Settings' turn-on, moved into its own component.
- **Nothing in flight**: slot 1 drawn apart from the layout (a layout of one group, never kept), a
  node with no pick, the watched label named when the watch is on.
- **Every node carries `measured`** (decision 1185, new), the size the layout gave it: found by the
  real run. React Flow drops a node's handles when it gets a new node object with no `measured`
  (`parseHandles`), so on each part's change every edge at a changed node was drawn as nothing for
  a frame and mounted anew, and a mounted pulse starts its CSS animation over (Chromium restarts an
  animation whose element is moved or new: 583 ms in, 33 ms after). On the live stream a pulse
  started again up to six times; the stand-in stream's tests sent one change and never saw it.
- **Two more real moments**: HV13b at 15:15:20 (proof 01) and this repository's Hive off of 2
  November at 19:49:30 (proof 12), written by V112a's real-records test from trimmed copies
  (`packages/cli/test/fixtures/live/off/`); the moments' stand-in stream answers the day read too.
- **What V112d left** (1184): as planned, with the classification read by `useClassification` in
  `LiveDetails` and its brief a `text` section. Limits' Held is read from the groups' pauses and the
  queue's waits, not the part's holds: the real moment of HV12's pause holds a `paused` message,
  and a hold for usage exists only while it is drawn.
- **No change to the `hive` part, the layout or the routing.**

**Results.**

Beside the proofs (01, 04, 05, 06, 10, 11, 12, 16, 17), each state in dark and light at 2560, 1440
and 800 px, and the real run: the review page <https://claude.ai/artifact/XqhVNKs1FW8vvmBukNUEN7>
(private to its owner until shared). What matches: the head's line and figures as each proof
draws them; forming dashed, landed green with its countdown and `main`'s star, stopped red with who
stopped it, your turn violet; Hive off's strip, grey spine, paused groups and Turn on Hive; slot 1
free when nothing is in flight; two figures and three hints at 1440, the card floating with its
keys. What differs: the moments' records keep no repository name, no "on since" and no usage copy;
no part carries a forming group's chosen writer, when Hive was turned off nor what it stopped; the
proofs compose groups and draw a few wires where the records hold all; Hive off's band heads the
canvas's card rather than floating over it.

A real Hive run on a live stream, 17 November: this branch's `symbiote view` on `/tmp/hive-hv3/loc`
(a copy of HV13b's `durations` with a local bare `origin`), Live at 2560 × 1360 in Chromium, a reader
on `/api/events` and an observer in the page. Three goals by Claude Code writers (Haiku at low),
`npm test`, the running reviewer (Opus at high), landed through the merge queue, each in round 1;
Hive turned off while the second wrote, then on. $0.36 in all ($0.04 writing, $0.32 reviewing).

| From an event's line on disk | Messages | Median | p90 | Max |
|---|---|---|---|---|
| to its wire on the stream | 42 | 72 ms | 261 ms | 488 ms |
| to its wire drawn on the page | 42 | 86 ms | 282 ms | 654 ms |

Left out of the table: three "running review" relations, which join 10.4–13.7 s after the time
they carry (the review's start); the review's message had drawn the route 72–208 ms after it.
Pulses: the first two goals' 31 wires added 163 pulse elements (up to 7 for one wire); after the fix,
the third goal's 14 wires added 14. No page error; 47 and 16 layouts, one a part's change with a
new wire.

Every page at 1x, 1440 × 900, normal mode and Hive's, dark and light (Overview, Live, Git, Nucleus,
Skills, Monitor, Issues, History, Settings and its Hive mode page, Start): nothing uneven where V112e
changed something. The sidenav's rows look dim in the e2e shots only: Playwright's clock holds their
entry; on the real clock they are bright.

The cost, the built viewer on this machine against `main`'s (`e3b479b`, built from an archive), the
same measure on both: HV12's 13:11:45 shifted to now through the stand-in stream, a fresh page each
round, 10 rounds (median / max):

| Window | First paint, `main` | V112e | A part's change to its pulse drawn, `main` | V112e |
|---|---|---|---|---|
| 2560 × 1360 | 171 / 177 ms | 173–176 / 180–189 ms | 31 / 38 ms | 11–13 / 16–19 ms |
| 1440 × 900 | 158 / 176 ms | 160–171 / 171–188 ms | 27 / 33 ms | 9–10 / 18–19 ms |

First paint is from navigation to the frame that draws both groups and a chip (two runs of the
branch, hence the ranges); the canvas does not wait for the day read, which fills the head's
figures when it answers. A part's change is now about 18 ms quicker: no edge waits a frame for its
node's handles (1185).

Tests: `live-figures.test.ts` 10, `live-keys.test.ts` 14, and more in `live-age` (3), `live-view`
(2), `live-groups` (4), `live-words` (8), `live-card` (6), `live-flow` (1), each red first;
`live-wires-real.test.ts` 2 more and 2 more fixtures. e2e: `live-page.spec.ts` 10 (the entry, the
head at six moments and three widths, every look, Hive off, every key and the jumps' keys, the
narrow window, light, a burst of wires pulsing once), `live-run.spec.ts` 1 (the fake agent on the
real stream, from New goal to landed and gone), Live in `page-frame.spec.ts` (1440, 1920, and a
test at 2560) and `targets.spec.ts` (Hive off at three text sizes, and a group picked). `pnpm check`:
4,330 of 4,330. `pnpm test:e2e`: 536 of 540 at first — `issues-start` and `issues-queue` failing
their cleanup (`ENOTEMPTY` on a temporary folder), `title-bar` a width under load, all three passing
alone, and `live-run` pressing `l` while the new workspace's terminal had the focus (it clicks the
sidenav's entry now) —; then 539 of 540, `events.spec.ts`'s 500 ms timing test under load (4 of 4
alone); the nexus's 32 of 32.

| # | Question | Decision | Why |
|---|---|---|---|
| 1185 | What a Live node tells React Flow of its size | **Its `measured` size, the layout's: React Flow keeps its handles across a part's change, no edge is mounted anew, and a pulse runs once** (extends 1166) | A real run: a pulse started again up to six times, every edge at a changed node remounted |
