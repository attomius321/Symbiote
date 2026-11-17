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

## V112b spike — how many wires the canvas carries at once (2026-11-16, branch `feature/v112b-live-layout`)

Read the design's renderer (`spikes/hive-constellation/src/cons.js`, `spine()` and `draw()`), its
proofs 03, 03b, 07, 11, 16 and 16b, and V112a's part. Then replayed V112a's real records through
its own read (`liveService`, as `live-wires-real.test.ts` reads them): every second of HV13b's run
(131 s) and HV12's (1,311 s), every 5 s of HV4's (3,463 moments), counting the wires each moment
would draw.

**Learned**:
- **Fast runs say a lot in a minute**: one group of HV12 had 14 wires within its minute, 6 of them
  at one station; HV13b's #13 had 10. HV4, a milestone's slow rounds, never more than 3. Over the
  whole canvas, 22 wires at once (HV12, three groups).
- **Most of them join the same two ends**: the 14 are 7 pairs of a station and a participant, the
  22 are 13 (`hive → check` and `check → hive`, two messages from Hive to the writer). One route a
  pair halves the lanes a channel needs (decision 1161).
- **The proofs' channel at 1440 holds no burst**: `cons.js` takes it from the canvas's height, 67
  px at 1440 × 900. A lane starts 34 px from the group's edge (its chip) and ends 16 px above the
  region labels: one lane at the proofs' 18 px apart, three at 8. HV13b's #13 needed eight at
  15:17:37. At 2560 × 1360 the channel is 170 px: 11 lanes at 12 px.
- **A slot needs memory**: with A in slot 1 and B in slot 2, B must stay in slot 2 when A leaves.
  Nothing in the parts says where B was: a replay of every workspace's start and end fails once a
  workspace is cleaned up (it leaves the list, and a later group would take its slot in the
  replay). The last layout's slots are an input (decision 1160).
- **The cons.js layout moved things the design said would not move**: with no group below the
  spine it centred the top row and the spine together, so a fourth group arriving moved all three
  above; lanes were given in drawing order, and arrival points sorted by the groups' x, so a new
  wire moved older ones. Both are kept per route and slot here.
- **A forming group is a taken issue**: the film (proofs 18) draws none while an issue is let in or
  classified, one once it is taken; proof 08 draws a take held for the person's Start as one. An
  issue not yet classified that waits its turn has an `issues → write` wire in V112a's part
  (`live-wires.ts`), whose group the layout cannot draw.

## V112b — the layout, pure: the spine, kept slots, a route for each pair of ends (2026-11-16, branch `feature/v112b-live-layout`)

Built `packages/viewer/src/live/live-layout.ts` and `live-groups.ts` (decisions 1159–1164), tests
first. Read `cons.js`'s numbers by rendering the spike's page in Chromium at the proofs' windows,
then replayed V112a's real records through the layout, each moment with the last one's `kept`,
and measured its cost at 1, 6 and 9 groups.

**Learned**:
- **The replay found what the unit tests did not**: the first layout passed its 22 tests, and the
  replay and the load showed five places where room ran out. Under a group's tab (rows below the
  spine) a channel had two lanes fewer. Hive's six arrivals a side could not take nine groups. A
  third row climbed the gap beside its group and crowded the channel under the spine. A request
  opened right over GitHub pushed out its own push for 45 s. And a full channel made every newcomer
  try every older route: 113 ms for nine bursting groups.
- **Floating-point noise picked a gap**: Hive is exactly midway between the two gaps beside its
  column, and 1e-13 px sent every third-row route up the same one. Distances are compared to half a
  pixel now.
- **Ports from the outermost inward nest a station's routes**: with the inner port given first,
  the oldest route took the port nearest the station and the lane nearest the group, so every
  newer one crossed it just under the station (the SVG drawing showed it; no test did). Lanes from
  the group's edge and ports from the outside in cross neither at the port nor at the arrival.
- **8 px lanes at 1440 were too wide, 6 are legible**: nine lanes in the plan's 98 px draw six
  groups at the canvas's measured peak whole; eight lanes at 8 px in 106 px left 5 of 45 out.
- **What a full channel drops in real runs is a landed group's last words**: at 1440 one wire of
  HV13b and one of HV12, each in the last 1 to 2 s before their group, landed 30 s before, left
  the canvas. At 2560 none.
- **A forming group's entry has no time but its label's**: ordering by it put #14 before #13. The
  queue's order after the workspaces' is what the proofs show.
- **A bare SVG document never screenshots** in this Chromium (30 s timeouts, animation frames
  fine); the same SVG inside an HTML page does.

**Verification**: `live-groups.test.ts` 5 and `live-layout.test.ts` 23, red first (the full
channel's and the station's other side's against the code before them); V112a's six real moments
at both scales, every wire drawn, no two routes in one lane. The replay (9,810 moments a scale): no
lane shared, no slot or living route moved. The cost: under 1 ms (p95) with `kept` at every load;
from nothing 2.5 ms (p95) for nine groups at the measured peak at 2560, 8.2 at 1440. `pnpm check`
4,197 of 4,197; `pnpm build`.

Not verified: nothing is drawn before V112c (no screenshot against the proofs); the layout drawn as
plain SVG at four moments and looked at; chips' packing along a group's edge (V112c).

Merged into main (2026-11-17).

## V112c spike — what drawing the layout asks for (2026-11-17, branch `feature/v112c-live-canvas`)

Read V112b's layout and what it leaves to the canvas, the design's renderer (`cons.js`, `cons.css`)
and its proofs 04, 11 and 16, and how the viewer draws React Flow at fixed positions
(`diff/Canvas.tsx`, `graph/FileNode.tsx`). Ran the layout on V112a's six real moments at both
canvases and counted the chips each group's edge carries, with their words' widths from Geist's
measured advances (`map-labels.ts`).

**Learned**:
- **The proofs drew a few wires; the parts have them all**: HV12's 13:11:45 has 19 wires over 14
  routes, proof 11 draws 3. At HV13b's 15:17:37, #13 has 8 routes leaving its edge, four at Write
  (anchors at x 45, 63, 69 and 75 of 540 px), and their chips need about 1,662 px with their words,
  220 as icons. A chip a route cannot keep its words at a busy group: the row folds them (decision
  1167).
- **At 1440 both rows and the spine are 784 px high with their tabs**, in the spike's 754 px canvas:
  0.96 shows them whole, captions at 12.5 px (decision 1168).
- **Nothing reads the `hive` part yet**, and nothing carries a group's spend or `main`'s tip: a node
  says what the stream's parts carry (decision 1171).
- **A pulse can be CSS on the route's own path**: a dash of zero length with a round cap, moved by
  `stroke-dashoffset`, so reduced motion stops it without a script (decision 1166).

## V112c — the canvas: React Flow at the layout's positions (2026-11-17, branch `feature/v112c-live-canvas`)

Built Live's canvas at `/live` (decisions 1165–1172): the pure parts first (a wire's age, the
chips' rows, the nodes' words, the layout as React Flow's nodes and edges, the first view and
`kept` in the tab), then the page, the nodes and one `live-wire` edge, then an e2e spec over
V112a's six real moments served through a stand-in for the page's stream. Each moment shot at 2560
and 1440 beside the proof it matches (review page in the plan's results), and the cost measured on
the busiest real moment and on nine groups at V112b's peak.

**Learned**:
- **Class names are global, and Live's collided**: `.check`, `.review`, `.hive` and `.main` are
  other pages' classes. The Check station's hexagon drew 13 px wide and Review's name 0 px high,
  with no error anywhere; the first screenshot showed it. Live's modifiers are data attributes.
- **Every React Flow gets the review graph's type scale** (`.react-flow` in `base.css`, 438): a
  canvas drawn at the page's sizes has to inherit them back.
- **Scaled text sets its letters unevenly**: fitted at 0.96, the 1440 shot read "con flict" and
  "Son net". The first view stays at 100 % and starts at the top when both rows do not fit; the
  fit was the plan's choice, the shot reversed it (1168).
- **A layout before the parts gives the kept slots away**: on a reload the first layout had no
  group, and its `kept` (no slots) replaced the tab's. Only the reload spec showed it; the canvas
  now waits for its parts.
- **A routed stream ends**: a `page.route` answer to `/api/events` closes, and the sidenav says the
  stream was lost. A stand-in `EventSource` in the page stays open, takes changes from the spec
  and replays its latest state on a reload, as the server does.
- **Chromium lays Geist out in whole pixels at caption sizes**: a span of 20 of each character
  gives the advances, and a string's sum is within a pixel or two of its drawn width; the chips'
  packing stays pure on them.
- **Real moments carry many more wires than the proofs**: 2–19 against 1–4. A busy group's chips
  fold to their icons (46 of 78 over the six moments at both scales), and a chip moved along its
  row can be 238 px from its wire (41 of 78 sit on their own): what V112d's hover should answer.
- **A landed group's wires are a landing's last minute**: without drawing the group for 30 s,
  HV13b's 15:17:37 drew #14 alone (1172).
- **The first paint's long frame is the canvas itself**: 40–47 ms of script when the stream's
  first state arrives for nine groups; afterwards no long frame while pulses and rings run.

**Verification**: unit tests first, each red for its reason: `live-age` 10, `live-chips` 10,
`live-words` 14, `live-flow` 18, `live-view` 4, `live-groups` 1 more, `pages` 1 more, `server` 1
more and the routes' snapshots. e2e `live.spec.ts` 10 (the six moments at both windows; age with a
pinned clock; a hold; one pulse a wire; reduced motion in the browser: the ring drawn and still,
no pulse animated; a reload's slots). Cost, 10 rounds: first paint 137–175 ms (median), a part's
change 5.5–9.6 ms of script, 1.3–2.8 ms of main thread a frame while pulses and rings run, no long
frame. `pnpm check` 4,245 of 4,245; `pnpm build`; `pnpm test:e2e` 516 of 516, the nexus's 32 of 32.

Not verified: a real Hive run on a live stream; the light theme and the narrow window (V112e); chip
widths at the compact and large text sizes in a browser; the chips' folds over the replayed runs.

Merged into main (2026-11-17).

## V112d spike — what the card has to say, and where it is recorded (2026-11-17, branch `feature/v112d-live-details`)

Read the design's card and hover proofs (03, 04, 05, 08, 13, 14, 15, 17) and its card's data
(`states.js`, `panels.js`), what the viewer already reads for a workspace (the Thread tab's
`/api/workspaces/activity`, the Run tab's `/api/workspaces/hive` and `/api/workspaces/hive/log`),
and the real records behind V112c's six moments: HV13b's and HV12's activity and review logs, and
this repository's HV4 workspace. Counted, for each group at each moment, the writer's calls and the
reviewer's log lines recorded by then.

**Learned**:
- **The parts say what a group does now, the records what it did**: the `workspaces` part has the
  writer's last call and, while a review runs, the reviewer's; the records hold 0–182 writer's
  calls before the moments (HV4's activity file 576 KB, 484 lines) and 9–74 lines of a review's
  log. The card reads them for the group picked; a hover does not.
- **The writer's words are rare**: Bash's `about` is on 2 of the last 5 calls at HV13b and on none
  in HV12's and HV4's records. The card writes a call without words as its command, short.
- **The reviewer's log has its words**: `say` lines ("Reading the runner's landing code next…")
  between its calls and their results; the proofs' quotes are those.
- **A chip far from its wire needs its route lit**: 37 of 78 chips are off their own wire, up to
  238 px from its port (V112c's count); a hover that lights the route and lists its wires answers
  both that and the 46 folded chips.
- **The largest read is cheap**: HV4's activity answer, 576 KB, parses in 0.6 ms (median of 50,
  Node).


## V112d — the details card, the hover card and the jumps (2026-11-17, branch `feature/v112d-live-details`)

Built picks on Live's canvas and the details card (decisions 1173–1177): what a group, a station,
a participant or Hive said last, the writer's calls from its activity and the reviewer's lines from
its review's log; a hover card for a station and for a chip or a trace, which lights its route;
the jumps (Terminal, Run tab, the issue, the request) and "← Live" in the workspace's head. Tests
first on trimmed copies of the real records behind V112c's six moments
(`packages/viewer/test/fixtures/live/records/`), then the canvas's picks and hovers, the card,
the hover card, the e2e spec with the card's reads answered from the records cut at each moment,
the shots beside the proofs and the cost.

**Learned**:
- **Playwright's clock fakes `performance`**: under `page.clock`, `performance.measure` and
  `getEntriesByName` keep nothing, so the first "no layout" check compared 0 with 0 and would have
  passed whatever ran. A probe showed it (`performance.measure` was the fake's). The canvas's box
  now counts its layouts (`data-layouts`), and the measurements run on the real clock with each
  moment shifted to now, as V112c's did.
- **A pinned clock swallows the click after a pan**: d3 drops the click that ends a drag and lets
  clicks through again after a 0 ms timer, which a paused clock never runs. The spec runs the
  clock 10 ms after its pan.
- **A test that takes its time ages the wires**: on the real clock a moment's oldest wires leave at
  60 s, the canvas lays out again (1165) and their chips go: "element is not stable" was a chip
  being removed under the pointer. The spec pins the clock once the canvas is drawn.
- **A custom edge never sees its class**: React Flow puts an edge's `className` on its wrapper, and
  the chip is drawn outside it (`EdgeLabelRenderer`), so the lit mark rides in the edge's data too.
  Only that edge's object changes; the other routes dim by `:has()` on the canvas.
- **Class names are global, again**: a first rule colouring `[data-tone='run'] > .icon` would have
  recoloured every `StatusLabel`'s icon on every page; the tones are scoped to Live's own marks.
  `.live-card` was taken too (the canvas's card): the component is `LiveDetails`.
- **The shots found repeats no test did**: a landing that landed said "landed" twice, a stopped
  review's summary ran to six lines, a participant's state stood in its head and under its name.
- **The largest read is cheap**: HV4's 576 KB activity answers in 8.1 ms through a real
  `symbiote view` (median of 21) and parses in 0.6 ms; reading it only while the writer's lines
  show keeps a busy writer's card from reading it at every call for nothing.

**Verification**: unit tests first, each red for its reason but the cut of a long command:
`live-card` 18, `live-hover` 6, `live-pick` 7, `tab-address` 2 more. e2e `live-card.spec.ts` 8
(picks and their lines from the records, a folded chip's, a trace's and a station's hover, the
jumps and "← Live" after a pan and a pick, a request, three rounds, the floating card at 1440,
every pick and hover of the six moments, 150, with no layout), `live.spec.ts` 10 unchanged.
`pnpm check` 4,278 of 4,278; `pnpm test:e2e` 524 of 524 (a first run's two failures: this spec
read the chips before the edges drew them, now waited for; `settings.spec.ts`'s known advisor
flake, 5 of 5 alone), the nexus's 32 of 32. Cost, 10
rounds: a pick 21–35 ms to its card drawn (median), 4–9 ms of main thread; a chip's hover 25–27 ms
to its route lit and its card, 3–5 ms; 0 layouts. Shots beside proofs 03–17 on the review page
(the plan's results).

Not verified: a real Hive run on a live stream; a running agent's terminal behind the Terminal
jump (the harness opens these records' workspaces on their thread); the light theme and the
narrow window (V112e); the cost on another machine.

Merged into main (2026-11-17).

## V112e spike — what Live lacks to be a page (2026-11-17, branch `feature/v112e-live-page`)

Shot `main`'s Live (`e3b479b`) through a measuring spec (not committed) on V112c's six real moments
and HV4's 08:22:51 with Hive off, in Hive mode, at 2560 × 1360, 1440 × 900, 1024 × 768 and 800 ×
900, dark and light; read the design's states (`spikes/hive-constellation/src/states.js`,
`cons.css`) and proofs 01, 04, 05, 06, 10, 12, 16b, 18 against what the page draws.

**Learned**:
- **Only the status label says a group's state**: a forming, landed or stopped group is a solid
  card with its shadow, as any; no rule reads `data-forming`. With Hive off the acting station
  stays amber and its line keeps the agent's spinner.
- **A narrow canvas cuts slot 1**: the first view centres the layout's frame whatever its width; a
  group is 300 px at least, so under a 984 px canvas slot 1 starts off the canvas's left: 102 px at
  1024 × 768 with the sidenav open, 84 px at 800 × 900 in the drawer's window. The foot's fit
  button is cut at 800.
- **A landed group has no time of its own on the page**: the page's clock moves at a part's change
  or a wire's phase, so its 30 s end when one of those comes.
- **What the head needs is read already**: `hiveFigures` over the Overview's day read, the queue's
  label in the `hive` part, since when Hive is on in `/api/hive/state`. Nothing carries when Hive
  was turned off, nor what it stopped (proof 12's card): left out.
- **Tab cannot be Live's key**: the design's Tab would keep keyboard users on the canvas; the
  arrows walk the picked group's stations instead (decision 1179).
- **Trusted paths outlive their folders**: `/tmp/hive-hv3/loc` is still trusted by Claude Code and
  gone, so the real run can make it again with a local `origin`, away from GitHub and this
  checkout's `symbiote/`.

## V112e — the page: the entry, the keys, the head, the looks, Hive off, a real run (2026-11-17, branch `feature/v112e-live-page`)

Made Live a page a person finds and uses (decisions 1178–1185): second in the sidenav and on `l`,
its keys with their hints, the head's line and Hive's four figures, the looks of forming, landed,
stopped, your turn and Hive off, nothing in flight said in slot 1, the narrow window, and of what
V112d left a forming group's classification and Limits' Held. Tests first on the pure parts, then
the page; two more real moments (HV13b at 15:15:20, this repository's Hive off of 2 November);
e2e on the stand-in stream and on the real stream with the fake agent; the shots beside the proofs;
then a real Hive run on a live stream.

**Learned**:
- **Only a live stream showed the pulse starting over**: React Flow drops a node's handles when it
  gets a new node object with no `measured` size, so each part's change drew every edge at a
  changed node as nothing for a frame and mounted it anew, and Chromium starts a mounted (or
  moved) element's CSS animation from its start. 31 real wires added 163 pulse elements, one wire
  7; the stand-in stream's tests sent one change at a time. Every node now carries its measured
  size (decision 1185): 14 real wires, 14 pulses.
- **On a live stream a wire is drawn 86 ms after its line on disk** (median of 42; p90 282, max
  654), 72 ms of it on the stream. A running review's relation that holds joins 10–14 s after the
  time it carries; its message has drawn the route by then.
- **Hive off left a tether and an amber station**: `liveGroups` gave a tether to any group in flight
  and the words kept the step's station acting; Hive off now says what it did to each step, in its
  question's words (`offWords`).
- **A centred first view cut slot 1 under 984 px of canvas** (102 px at 1024, 84 at 800): the view
  starts at the frame's left when the frame is wider.
- **The proofs' heads follow one rule**: In flight and Spent today, between them the first two of
  Your turn, Stopped, Issues waiting and Landed today not 0 (else Your turn and Landed today), Hive's
  state first when paused or off; only proof 08 orders its two otherwise.
- **Hive's card and the head disagreed**: the card counted a forming group in flight, the head did
  not; it is apart now ("Forming").
- **Playwright's clock dims the sidenav's rows in shots**: their entry waits on a timer the pinned
  clock holds; on the real clock they are bright. Not a fault of the page.
- **One-time page keys**: a key traded by `curl` leaves the browser's tab read-only (its notice over
  the canvas's corner); a run that drives the API and the page takes the key from the page.

**Verification**: unit tests first, each red for its reason: `live-figures` 10, `live-keys` 14,
`live-age` 3, `live-view` 2, `live-groups` 4, `live-words` 8, `live-card` 6, `live-flow` 1; CLI
`live-wires-real` 2 and 2 fixtures (written with them). e2e: `live-page.spec.ts` 10,
`live-run.spec.ts` 1, Live in `page-frame.spec.ts` and `targets.spec.ts`; `live.spec.ts` and
`live-card.spec.ts` passing (V112d's "2 in flight" now 1). `pnpm check` 4,330 of 4,330.
`pnpm test:e2e` 539 of 540 (`events.spec.ts`'s timing test under load, 4 of 4 alone; a first run's
three load flakes passing alone), the nexus's 32 of 32. Cost against `main`, the same measure:
first paint within 2–13 ms (171 against 173–176 ms at 2560, median of 10), a part's change to its
pulse about 18 ms quicker (31 against 11–13 ms). Shots of
every state in both themes at 2560, 1440 and 800 beside proofs 01, 04, 05, 06, 10, 11, 12, 16 and 17
(the plan's results). A real Hive run: three goals landed, $0.36.

Not verified: the label watch and the issue queue on a real forge with Live open (the run had no
forge: forming groups are verified on HV13b's records); the chips' widths at the compact and large
text sizes (the targets run at all three, the chips' cut check at the default only); a running
agent's terminal behind the Terminal jump; the cost on another machine.

