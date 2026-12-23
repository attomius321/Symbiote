# V117 — Live in normal mode

[Index](../PLAN.md) · [Journal](../journal/v117-normal-live.md) · [The design](../../spikes/normal-live-design/README.md)

**Status:** V117a merged (`eb0f120`), V117b merged (`43002ee`). V117c built (2026-11-20), merged into `main` on 2026-11-20, on branch `feature/v117c-normal-live-page` (the workspace's, from `main` at
`43002ee`); the person's OK on its plan on 2026-11-20: the details card's option A, the engine's
two changes, and the one Live spec test moved.

**Problem.** Live (V112) draws only Hive's working groups. In normal mode the person is the one in
the loop, and Live is not in the sidenav. The design is merged (`spikes/normal-live-design/`, the
person chose take A, the spine): Nucleus · You · Landing on the spine, each open workspace a group
in a fixed slot, its loop Plan · Work · Review · Merge.

Live's engine cannot draw it today. Measured on `main` (`22248d1`), the engine's files hold
Hive's names and import Hive's modules:

| Engine file | Hive in it |
|---|---|
| `live-layout.ts` | the regions and stations (28–41), Hive's disc (374), the request (486, 522, 555), Write and Review's arc (530–531), the tether to Hive (590) |
| `live-flow.ts` | the stations' names (254) |
| `live-pick.ts` | `HIVE_PICK`, `kind: 'hive'`, `p:hive` (11–20, 63, 113) |
| `live-keys.ts` | Hive on the spine (16); the request and the forge's jumps (69) |
| `useLiveKeys.ts` | `LIVE_SHARED` (from `live-words.ts`), `'hive'` (118), `HIVE_PICK` (125) |
| `LiveCanvas.tsx` | `HIVE_PICK` (59, 260, 273); `routeHover` and `stationHover` from `live-hover.ts`; the keys' words ("Hive picked again") |
| `LiveNodes.tsx` | the icons (40–74), Hive off's Nucleus (154), the request's star (298); `clockWords` from `workspaces/hive-live.ts`; `useSecond` from `useLive.ts` |
| `LiveWire.tsx` | `useSecond` from `useLive.ts` |
| `live-age.ts` | `clockWords` from `workspaces/hive-live.ts` |
| `LiveHover.tsx` | `SaidLine` from `LiveDetails.tsx` |

The engine also takes its input types from Hive's modules (`LiveGroupIn`, `LiveGroupWords`,
`LiveJump`, `LiveHover`…): 14 names in 7 files.

**Goal.** Live in normal mode, built so that it cannot add a bug to Hive's Live. Three steps,
each a workspace of its own, each landing only with its proof:

- **V117a** (a refactor): Live's engine draws whatever participants and stations the mode passes,
  through a `LiveSpec`. Hive's values move out of the engine. Hive's Live is unchanged, proved by
  goldens of V112a's real moments.
- **V117b**: normal mode's wires, a `normal` part of `/api/events`. New files only.
- **V117c**: the normal-mode page, picked by mode as the Overview is.

## V117a · Live's engine takes its mode

### The engine and Hive

The engine is these files of `src/live/`: `live-spec.ts`, `live-layout.ts`, `live-flow.ts`,
`live-age.ts`, `live-chips.ts`, `live-view.ts`, `live-pick.ts`, `live-keys.ts`, `useLiveKeys.ts`,
`useSecond.ts`, `LiveCanvas.tsx`, `LiveNodes.tsx`, `LiveWire.tsx`, `LiveHover.tsx`, `LiveSaid.tsx`,
and `Live.css`. Hive's are `hive-live-spec.tsx`, `live-card.ts`, `live-words.ts`,
`live-groups.ts`, `live-hover.ts`, `live-figures.ts`, `LiveDetails.tsx`, `LivePage.tsx` and
`useLive.ts`. Hive's import the engine; the engine imports none of Hive's, types included.

### `live-spec.ts`: what a mode gives the engine

`LiveSpec<P, S>`, generic in the mode's participant names `P` and station names `S`:

- `regions`: the spine's three regions, one under each column, each with its name and one to three
  participants, in order;
- `stations`: a group's stations in its loop's order; `asked`, the one drawn only when a group asks
  for it or a wire reaches it (Hive's request, a star, not a hexagon);
- `core`: the larger disc, and the pick when nothing is picked; `storedCore`, the pick's kind as the
  tab keeps it;
- `tether`: a group with no wire is tethered to the core, or not;
- `arc`: the round's arc from one station back to another, or none;
- `wired`: participants drawn only while a wire reaches them;
- the stations' names and icons, a participant's icon, the keys of the card's jumps and the keys'
  hint words.

It also holds the shapes the engine reads, each generic in `P` and `S`: a group's input, the
nodes' words (`LiveGroupWords`, `LiveStationWords`, `LiveParticipantWords`, `LiveTone`), a said
line, a hover and its card, a jump, a wire (`LiveWireIn`, which core's `LiveWire` is).

### `hive-live-spec.tsx`: Hive's values

`HIVE_LIVE`: Issues (watch, issues, classifier) · Hive (alpha, hive, limits) · Landing
(merge-queue, main, forge); Write · Check · Review · Land, the request asked; Hive the core, kept
as `hive`; tethered; the arc from Review to Write; none wired only. Hive's mark and icons move
here from `LiveNodes.tsx`; `.tsx` for them.

The engine's functions take the spec first. Hive's tests and modules call them without it
(`liveLayout({ width, groups, wires })`, about 100 calls), so `hive-live-spec.tsx` also exports
them bound to `HIVE_LIVE` under their names: `liveLayout`, `liveFrame`, `participantTones`,
`participantPick`, `pickOfNode`, `pickOfRoute`, `decorateLive`, `readLiveView`, `writeLiveView`,
`stepAlong`, `jumpOfKey`, `keyOfJump`, with `HIVE_PICK`, `LIVE_REGIONS`, `LIVE_STATION_ORDER` and
Hive's `LivePick`. A test's diff is its import lines.

### Moves out of the engine's way

- `clockWords` to `ui/clock-words.ts`, re-exported by `workspaces/hive-live.ts` (11 importers).
- `SaidLine` (with its marks) to `live/LiveSaid.tsx`, imported back by `LiveDetails.tsx`.
- `useSecond`, the page's tick, from `useLive.ts` to `live/useSecond.ts`.
- The types above from `live-groups.ts`, `live-words.ts`, `live-card.ts` and `live-hover.ts` to
  `live-spec.ts`. Each Hive module keeps its name as an alias at Hive's names
  (`LiveGroupWords = …<LiveStation>`): its importers do not change.
- The hover card: `LiveCanvas` takes `hover(what, layout)` from `LivePage`, which calls
  `routeHover` and `stationHover`; the canvas no longer takes the workspaces.

### Hive's pick

In memory the core's pick is the engine's `{ kind: 'core' }`: the engine holds no `'hive'`, and a
kind typed `string` would end narrowing on `pick.kind === 'group'`. The tab writes and reads it
as `spec.storedCore`, Hive's `hive`: a view kept by `main`'s code reads back, and no stored view is
dropped. `LivePage`'s two `shown.kind !== 'hive'` compare with `HIVE_PICK.kind`.

### What the engine gains (Hive's values leave each as it was)

- A region spreads its participants at (2k+1)/2n of its column (Hive's n = 3: (2k+1)/6, as now).
- A participant `wired` keeps its place while not drawn, and the bus spans every place: nothing
  moves when it comes.
- `tether: false` draws no tether; no `arc`, no arc in the group's box or node.

Left in the engine, drawn only from Hive's inputs: the free slot's words (`idle`) and the group
tab's "from #issue" line. `Live.css` keeps its `data-participant='hive'` rules; V117c's larger You
disc needs a rule of its own.

### Verification

1. **First commit, on `main`'s code:** `test/live-golden.test.ts`. At each of the 8 moments of
   `e2e/live-data.ts` (V112a's fixtures in `test/fixtures/live/`; `records/` feeds only the details
   card), `liveLayout` at 1,828 and 1,016 px, `liveNodes` and `liveEdges`, built as `LivePage`
   builds them, to `test/__snapshots__/live/` (16 files, 511 KB). Each run's later moments laid
   out with the earlier one's `kept` give the same files. It passes after the refactor with no `-u`.
2. Every `live-*.test.ts` passes; `git diff main` of them is import lines only.
3. `git diff main -- packages/viewer/e2e` is empty; the e2e specs `live`, `live-card`,
   `live-page`, `live-run` pass.
4. **The guard**, `test/live-modes.test.ts`: the engine's files and Hive's, by name. It parses each
   engine `.ts`/`.tsx` with TypeScript and fails on an import or re-export of a Hive module
   (`import type` too; Hive's files above, `../workspaces/hive-*`, `../settings/hive-*`,
   `../overview/hive-*`, `@symbiote/core/hive-words`), and on a string literal from core's
   `LIVE_SHARED` or `LIVE_STATIONS`. A second check fails on a file of `src/live/` in neither list.
   Shown failing once.
5. `test/live-spec.test.ts`, on a test spec: no tether, no arc, a participant shown only while
   wired, one and two participants in a region; Hive's core pick stored as `{"kind":"hive"}` and
   read back.
6. `pnpm check`, `pnpm build`, `pnpm test:e2e`.

### Risks

- A Hive value missed in the move changes Hive's picture: the goldens catch the layout, nodes and
  edges; the e2e specs the canvas, picks and keys.
- Generic types reaching Hive's code: Hive's aliases keep its names at Hive's types, so
  `layout.spine.participants.hive` still typechecks.
- A pick kept in the tab before V117a: the stored kind is unchanged, and a test reads one back.

### As built

What differs from the plan above, and why:

- **The core is a type of its own**: `LiveSpec<P, S, C extends P>`, and a pick's participant is
  `Exclude<P, C>`. Hive's pick never names Hive as a participant. Without `C`, the canvas's
  `onPick` could not take Hive's `LivePick` without a cast.
- **Hive's `LiveLayout` says each group has its arc.** The engine's `arc` is optional; Hive always
  draws one, and its tests read `arc.path` unguarded. The bound `liveLayout` asserts the type, the
  one cast in `hive-live-spec.tsx`.
- **Some functions take only the fields they read**: `readLiveView` and `writeLiveView` take
  `Pick<LiveSpec, 'storedCore'>`, `decorateLive` the `core`, `jumpOfKey` and `keyOfJump` the
  `jumpKeys`.
- **The nodes and the hover card read the spec from a context**, `LiveSpecContext` in
  `LiveNodes.tsx`, which `LiveCanvas` provides. React Flow's node types are one object for the
  page's life, so the spec cannot ride in them.
- **`useLiveKeys` walks the spine's drawn participants**: a hidden one is skipped.
- **The golden's kept pass compares with the same 16 files.** At V112a's moments a layout from the
  earlier one's `kept` is byte-identical.
- **`live-golden.test.ts`'s own import lines changed** in the refactor, as the other tests' did:
  `liveLayout` and `participantTones` come from `hive-live-spec.tsx`.
- `SaidLine`'s marks (`MARKS`) moved with it, and `LiveDetails.tsx` imports them back for its rows.

Results: see the journal. The diff of `packages/viewer/src` against `main` is 24 files, +1,034 and
−687. The new files are `live-spec.ts` (176 lines), `hive-live-spec.tsx` (187), `useSecond.ts`,
`LiveSaid.tsx` and `ui/clock-words.ts`. The tests' diff is import lines only, and the e2e specs are
unchanged.

## V117b · Normal mode's wires

As the design's build plan says (`spikes/normal-live-design/README.md`, "V117b"): new files only,
registered in `events.ts`, `server-context.ts` and `command-view.ts` (and one line of `server.ts`,
where every part's read is wired); the viewer is not touched. Decisions 1230–1237.

### The part

`normal` on `/api/events` (`NormalLive`, `packages/core/src/normal-live.ts`, types only):

- `wires`, oldest first, each `{ id, kind, group?, from, to, at, holds?, place?, tool? }`. An end
  is a station of the group (`plan`, `work`, `review`, `merge`) or a participant (`nucleus`, `you`,
  `merge-queue`, `merger`, `main`). No words: V117c writes them.
- `turns`: each open workspace in a live turn, `{ branch, since, by }`, `by` who sent the prompt
  that started it (decision 1233).
- `merges: { keptFrom? }`: the oldest kept merge's queueing (decision 1225).

| Wire | From the records | Kept |
|---|---|---|
| Nucleus → Plan or Work: `started` | Nucleus's `start_workspace` call, the server's copy, its end | 2 min |
| Nucleus → You: `confirm` | a `confirm` asked, paired with its end by its `ask`, before its `until` | holds |
| You → Nucleus: `said` | a prompt to Nucleus that is no task notification or agent message | 2 min, or until its report |
| You → Work: `said`, `ok` | a thread's prompt labelled `person`; `ok` the first after a plan | 2 min, or until its report |
| Plan, Work, Review → You: `plan`, `question`, `permission`, `report` | the thread: its turn ended in a report (a plan while no message of yours or Symbiote's came after the brief), or an ask or a `permission_prompt` in the turn with no call after it | holds; a report until a verdict after it |
| You (Nucleus) → Review: `approve`, `request-changes`, `comment` | the review's verdicts; an Approve only when it queued no merge | 2 min |
| Merge → merge queue: `queued` (`place`), `merging`, `resolving`, `checking` | `merges.json`, normal mode's entries | holds |
| Merge queue → main: `landing`, then `landed` | `merges.json` | holds, then 2 min |
| Merge queue → merger: `conflict`; merger → merge queue: `resolved` | `merges.json` (decision 1224) | holds, then 2 min |
| Merge → You: `needs-you`, `ready` | `merges.json` | holds |

### Files

- `packages/cli/src/normal-live-wires.ts`: pure, `normalWires(input, now)`. Nothing dated after
  `now` counts, so a moment is the same read from its records later.
- `packages/cli/src/normal-live-read.ts`: `normalLiveService`. It reads the open workspaces'
  records (not finished, not Hive's), each one's thread tail (`readThreadEnd`, AR2's labels),
  its reviews and its activity file's time (`stat` only), the last 256 KB of Nucleus's activity
  (`readNucleusActivity`), and the merge queue. Each parse is kept until its file's size or time
  changes. Its two small helpers are its own, not `live-read.ts`'s.
- `events.ts`: `normal` in `EVENT_PARTS` and `ALONE`; `normalOfRecord` and `normalOfWrite` beside
  `partsOfRecord` and `partsOfWrite`, which do not change (decision 1235).

### Verification

1. `packages/cli/test/normal-live-wires.test.ts`: the part at the five moments, read by
   `normalLiveService` from `test/fixtures/normal-live/`, equals the wires of proofs a-1 to a-5.
   The five traps are tests, each shown failing with its handling removed.
2. `packages/cli/test/live-modes.test.ts`, the guard, shown failing once.
3. `events.test.ts`: new cases for `normal`, a thread write never yields `hive`.
4. `live-wires-real.test.ts` and `hive-live.test.ts` pass with no change.
5. A read of this repository's records under 20 ms; a real `symbiote view`'s `normal` part
   within about 300 ms of a thread write.
6. `pnpm check`, `pnpm build`, `pnpm test:e2e`.

### As built

What differs from the plan above, and why:

- **A message to an agent goes once it is answered.** Proofs a-3 and a-4 draw one message to
  Nucleus each; the records hold two and one more within two minutes ("Yes" at 09:36:04, answered
  at 09:36:28; a question at 09:39:30, answered at 09:40:08). The spike drew a message only while
  its receiver was in that turn. The part keeps a message to an agent two minutes, or until the
  agent's next report (decision 1236).
- **An Approve is the merge it queued** (decision 1237). At a-4 and a-5 an Approve was within two
  minutes; the proofs draw only the queue's relation. An Approve that queued nothing is a message.
- **`landed` stays two minutes**, as the brief says; the spike drew it for 10. No proof moment
  shows the difference.
- **The start wire is the call's end** (09:37:03 at a-3); the proof drew the workspace's
  `created`, a second earlier. The call is what the double-count trap is about.
- **Two existing assertions changed, not one.** `server.test.ts:5390` also checks the first state
  whole; it gains `"normal":null` as `events.test.ts:146` does. No other existing assertion changed.
- **`server.ts` changed by one line** (`normal: () => normalLive.read()`): the stream's reads are
  wired there.
- **One viewer file changed, for a fix the merge check asked for**: `src/diff/store.ts` holds a save
  while that name's load is on its way. `review-progress.spec.ts:225` failed on `main` too (8 of 15
  runs); the person asked for it fixed on this branch. Live's files are not touched.

Results: see the journal. Each trap's test fails with its handling removed, and four of the five
also fail a real moment. A warm read of this repository's records takes 8 ms (median); a real
`symbiote view` sends the part 37 ms after a thread's line (median of 50).

## V117c · The normal-mode page

As the design's build plan says ("V117c"): take A, the spine, drawn in normal mode by Live's
engine, the wires from V117b's `normal` part, picked at `/live` by mode as the Overview is.

### Measured before planning

- **The engine fixes the tab's storage keys.** `live-pick.ts:123` (`symbiote-live-view`) and
  `live-view.ts:50` (`symbiote-live-kept`) are constants, and `LiveCanvas` writes both itself: a
  page cannot give normal mode keys of its own from outside the engine.
- **The engine ages only Hive's wires.** `liveWiresAt`, `nextPhaseIn` and `nextChangeIn`
  (`live-age.ts`) take core's `LiveWire`, whose ends are Hive's. A normal wire's ends are
  `NormalEnd`; it is not assignable.
- **Three e2e checks expect Hive's page in normal mode.** `live-page.spec.ts:61–73` (normal mode,
  no Hive workspace: Live not listed, `l` opens Hive's page with its Hive-off strip),
  `targets.spec.ts:67` and `page-frame.spec.ts:164`. The brief asks both that the four Live specs
  pass unchanged and that normal mode get its own page: the first of these cannot hold.
- **Hive's moments in the e2e run in normal page mode.** `live-page.spec.ts`' head test serves
  moments with the `hive` part on and no Hive workspace open, the page's own mode normal. A route
  by the page's mode and `liveListed` alone would draw the normal page there.
- **"Normal mode, or `liveListed`" is always true**: in Hive mode `liveListed` is true. Live is
  listed in both modes; `liveListed` decides only which page and which tooltip.
- **The details card was drawn first**, over the real page at the spike's 09:41 moment: three
  options, both themes, 2,560 and 1,440 px
  (`packages/viewer/coverage/normal-live-card/`, ignored; published privately). The person chose
  **A**, Hive's card in normal mode's words.

### The engine's two changes (the person's OK)

- `LiveSpec` gains `stored: { view: string; kept: string }`, the tab's two keys. `readLiveView`,
  `writeLiveView` (`Pick<LiveSpec, 'storedCore' | 'stored'>`), `readKept` and `writeKept` take
  them; `LiveCanvas` passes its spec. Hive's spec passes `symbiote-live-view` and
  `symbiote-live-kept`, so a view Hive's page kept reads back.
- `liveWiresAt`, `nextPhaseIn` and `nextChangeIn` are generic in the wire,
  `W extends Pick<LiveWire, 'at' | 'holds'>`: types only.

Proof that Hive is unchanged: Hive's goldens (`live-golden.test.ts`) with no `-u`, every
`live-*.test.ts`, and the four Live e2e specs.

### The route

`live/LiveRoute.tsx` draws Hive's `LivePage` when the page is in Hive mode, the `hive` part says
Hive is on, or `liveListed` holds (a Hive workspace open while Hive is off, decision 1178);
otherwise `NormalLivePage`. Until the list and the `hive` part are read (or the page has no
stream) it draws the reading state: a page drawn in one mode is never redrawn in the other.
`Shell.tsx` draws `LiveRoute`. It is the one file of `src/live/` that imports
`src/normal-live/`, listed in the guard as neither the engine's nor Hive's.

### `src/normal-live/`

- `normal-live-spec.ts`: `NORMAL_LIVE`. Start (Nucleus) · You (`you`, the core, kept in the tab
  as `you`) · Landing (the merger's agent, the merge queue, `main`). Plan · Work · Review · Merge.
  No tether, no arc; the merger wired only. Keys: `j` `k`, `←` `→`, `↵` terminal, `r` review,
  `o` thread, `y`, `f`, `+` `−`, Esc (You picked again), `l`, `?`. Its storage keys
  `symbiote-normal-live-view` and `symbiote-normal-live-kept`.
- `normal-groups.ts` (pure): the groups (every open workspace not Hive's, in the order they
  started; a merged one for 30 s), each station's state and fact, the group's line, the head's
  figures (Working · Your turn · Merging), the participants' words and the You disc's, and the
  wires the page draws (the report-or-done gap dropped).
- `normal-live-words.ts` (pure): each wire's tone, icon and words; the hover card's words.
- `useNormalLive.ts`: the `normal` part from the stream.
- `NormalLiveDetails.tsx` and its pure words in `normal-card.ts`: option A. A group: its loop as
  rows, its plan or report (the first paragraph and its sections' names) or, while its agent
  works, its turn's last calls, and its wires. You, Nucleus, the merge queue and `main` have
  cards too. Its jumps: `↵` Terminal, `r` Review (once it has commits), `o` Thread ("Its plan"
  while a plan waits). It reads the thread (`useThread`) and the calls (`useTools`) only while
  it shows.
- `NormalLive.css`, after `Live.css` in `styles.css`: the You disc, Plan dashed, the empty state.
- `NormalLivePage.tsx`: as `LivePage`, the engine's frame classes, `.normal-live` on its root.

The sidenav lists Live second in both modes; its tooltip says the page `l` opens.

### Verification

1. `test/live-modes.test.ts` grows two checks, each shown failing once: `src/normal-live/**`
   imports from `src/live/` only the engine's listed files and no `hive…` module; no file of
   `src/live/` imports `src/normal-live/`, `LiveRoute.tsx` excepted.
2. `test/normal-groups.test.ts`, written first: the five moments' groups, stations, lines, the
   You disc and the figures; Plan dashed; the report-or-done drop. The moments' `normal` parts
   are `test/fixtures/normal-live/<moment>.json`, written by V117b's reader over its fixtures.
3. `e2e/normal-live.spec.ts` over `e2e/normal-live-data.ts` (`page.route` and the stand-in
   stream): the five moments, picks and keys, the storage apart from Hive's, the sidenav in both
   modes; screenshots beside proofs a-1 to a-5 and `a-1440-*`, both themes, the differences named
   in the journal.
4. Hive's goldens with no `-u`; `live`, `live-card`, `live-run` unchanged; `live-page` changed
   only in its normal-mode half (the person's OK).
5. `targets.spec.ts` and `page-frame.spec.ts` include the new page; every state at 1x, both
   themes, 2,560 × 1,360 and 1,440 × 900.
6. `viewer-check`: first paint, and a thread's write to its wire drawn, on a real `symbiote view`.
7. `pnpm check`, `pnpm build`, `pnpm test:e2e`.

### Risks

- The route drawing the wrong page for a moment: the four Live specs serve Hive's moments in
  normal page mode, and fail on it.
- A key change dropping Hive's kept view: Hive's keys are passed as they were, and a test reads a
  stored Hive view back.

### As built

What differs from the plan above, and why:

- **`r` is the page's own key.** A review is `/review/<branch>/`, a page loaded anew: the shell's
  `open`, which the engine's keys call for a jump, would draw the Overview for it. The spec's
  `jumpKeys.r` is empty; `NormalLivePage` opens the picked workspace's Review jump on `r` (its
  button shows the key), with the engine's rules for a key taken.
- **The viewer's stream knows the part.** `shell/events.ts`' `Parts` gains `normal` (one line):
  the page reads it as Hive's reads `hive`.
- **You's icon is new**: `PersonIcon`, lucide's user, in `ui/icons.tsx`.
- **The card's words are a pure module of their own**, `normal-card.ts`, as Hive's `live-card.ts`.
- **Nothing kept is said short.** With no merge in the queue's file, the queue says "nothing kept"
  and `main` "none kept": "not kept for this day" was cut at 1,440 px, and was false in a
  repository that never merged. Never "empty" (decision 1225).
- **The check's fact is its step's name** ("check", "install"), as proof a-4 says it; Hive's says
  the whole command.
- **The moments' workspace list comes from the spike's replay.** `test/fixtures/normal-live/make.mjs`
  reads the `normal` part with V117b's own reader over V117b's records; the records hold no
  `workspaces` part (Claude Code's list), so each workspace's state is the replay's, in the list's
  words.
- **The empty state is the Hive-off strip's look**: `Live.css`' `.live-off`, with
  `.normal-live-empty` beside it, says "No workspace open." on the canvas's card.

Results: see the journal. 19 unit tests on the five moments, 14 e2e tests, the guard's two checks
each shown failing on a stray import. First paint 113–206 ms (1 to 10 groups, median 164), a
thread's line to its wire drawn 47–56 ms (median 50), on a real `symbiote view`.

## Decisions

The spike's decisions taken (19 November 2026), numbered here:

| # | Question | Decision | Why |
|---|---|---|---|
| 1218 | Which take of Live in normal mode? | **A, the spine: the person's choice.** The spike had recommended B, Turns | One page language in both modes; it fits the engine Hive's Live has |
| 1219 | Where is it? | **The same page, Live, key `l`, picked by mode as the Overview is.** Hive keeps its page untouched | One place to look, as the Overview |
| 1220 | Who is the core? | **You: the larger disc in the middle of the spine, and the pick when nothing is picked.** Start (Nucleus) to your left, Landing to your right | In normal mode the person is the one in the loop |
| 1221 | A workspace's loop? | **Plan · Work · Review · Merge.** Plan dashed when the workspace did not plan first. Review is yours; Merge is the queue's | What a normal workspace goes through |
| 1222 | When does a wire say "you"? | **Only when what started the turn is checked:** a background task's notification is never drawn as you | 1,005 of the threads' 1,766 prompts are task notifications; 485 are typed by you |
| 1223 | Which wires? | **Only what crosses: a start, a Confirm, a message, a wait, a merge.** An agent working alone has no wire and no tether; its station and its line show it | A wire is a hand-off |
| 1224 | The merger's agent? | **On the spine only while it acts** (proof `a-5-queue`) | It acts once in six merges |
| 1225 | A day the merge queue forgot? | **Said: "not kept for this day", never "empty"** | `merges.json` keeps the last 6 merges |

V117a's, proposed:

| # | Question | Decision | Why |
|---|---|---|---|
| 1226 | How does Live's engine take its mode? | **A `LiveSpec` (`live/live-spec.ts`) passed to every engine function first, and to `LiveCanvas`. Hive's values, and the engine bound to them under the old names, are `hive-live-spec.tsx`; `LivePage` passes `HIVE_LIVE`. No engine file imports a Hive module, types included, nor holds a Hive name as a string literal (`test/live-modes.test.ts`)** | The two modes apart in the code: a normal-mode change cannot reach Hive's values. Bound names keep Hive's tests' calls as they were |
| 1227 | Hive's pick in memory and in the tab? | **The engine's `{ kind: 'core' }` in memory; kept in the tab as the spec's `storedCore`, Hive's `hive`** | The engine holds no `'hive'`; a view kept before V117a reads back |
| 1228 | A participant drawn only while wired? | **Keeps its place on the spine while not drawn; the bus spans every place** | Nothing drawn moves when it comes (1160's rule) |
| 1229 | How many participants a region? | **One to three, spread evenly under its column: (2k+1)/2n of its width** | Take A has Nucleus and You alone in theirs; Hive's three stay where they are |

V117b's, proposed:

| # | Question | Decision | Why |
|---|---|---|---|
| 1230 | Where do normal mode's wires come from? | **A part of `/api/events` of their own, `normal`: wires, turns and the merge queue's `keptFrom`; types in `core/normal-live.ts`, no words; made by `cli/normal-live-wires.ts` (pure) from what `normal-live-read.ts` reads. Neither imports Hive's wires, nor Hive's theirs (`packages/cli/test/live-modes.test.ts`)** | As Hive's `hive` part computes Hive's; a change to one cannot reach the other |
| 1231 | When is a prompt yours (1222)? | **A workspace's: when AR2's labeller (decision 741, `readThreadEnd`) says `person`. Nucleus's: when it starts with neither `<task-notification` nor `<agent-message`** | The labeller already tells the brief, Symbiote's senders, background tasks and subagents apart; Nucleus's lines carry no label |
| 1232 | Nucleus's records? | **Its Symbiote calls counted from the server's copy alone (`source: 'symbiote'`), never the hook's `mcp__symbiote__*`; a start drawn at its call's end. A Confirm paired with its end by its `ask`, waiting until its `until`** | Each call is written twice with different ids; an ask id is exact where the spike paired by words |
| 1233 | Does the part say who works? | **Yes: `turns`, each open workspace in a live turn, `{ branch, since, by }`. A turn with no prompt or call for 20 minutes is quiet and left out** | The 20-minute rule needs something to act on: take A draws no wire for a turn (1223). V117c needs `by` for each group's line, which the `workspaces` part does not carry |
| 1234 | The activity files? | **Stat'ed for their time, never read: the newest call. A call more than 1 s after an ask answers it. An activity ping reads `normal`** | A question answered stops waiting; the quiet rule sees calls. The question's own call starts as it is asked |
| 1235 | How is `normal` registered? | **In `EVENT_PARTS` and `ALONE`, each `ALONE` part a batch of its own. `normalOfRecord` and `normalOfWrite` beside `partsOfRecord` and `partsOfWrite`, which do not change. Read at once on a thread's or Nucleus's line, never behind Claude Code's list** | Hive's mappings and their assertions stay as they were; neither part waits for the other's read |
| 1236 | How long is a wire drawn? | **A message two minutes (a landing too: the spike drew 10); a message to an agent until its next report if sooner. A relation while it holds: a wait until answered, a report until a verdict after it** | The brief's rule; the proofs drew a message only while its turn was on |
| 1237 | Is an Approve a wire? | **As the merge it queued: the queue's relation. An Approve that queued nothing, Request changes and Comment are messages to Review, from you or from Nucleus (`via: nucleus`)** | Proofs a-4 and a-5 draw the queue, not the Approve that started it |

V117c's, proposed (the person chose 1245 from three rendered options):

| # | Question | Decision | Why |
|---|---|---|---|
| 1238 | Which page does `/live` draw? | **`LiveRoute`: Hive's `LivePage` in Hive mode (the page's or the `hive` part's), or while `liveListed` holds (1178); else `NormalLivePage`. Nothing until both parts are read** | One address, as the Overview; Hive's moments are served in normal page mode, and a page must not change mode under the person |
| 1239 | The tab's keys? | **The spec says them (`stored`): Hive's `symbiote-live-view` and `symbiote-live-kept` as they were; normal mode's `symbiote-normal-live-view` and `symbiote-normal-live-kept`** | Neither mode reads the other's view; Hive's kept views read back |
| 1240 | Wire ageing for another mode? | **`liveWiresAt`, `nextPhaseIn`, `nextChangeIn` generic in the wire: `Pick<LiveWire, 'at' \| 'holds'>`** | Types only; the rule is the same for both modes |
| 1241 | Which workspaces are groups? | **Every open workspace not Hive's, in the order they started; a merged one stays 30 s with its landing** | The design's slots; a landing seen, then gone, as Hive's (1181) |
| 1242 | The You disc? | **"N wait for you" or "nothing waits"; lit violet while a plan, a question, a permission or a report waits, Nucleus asks to confirm, or a merge waits for you. N is the head's "Your turn"** | The core is the person (1220); one count in two places |
| 1243 | A report the agent finished with nothing to review? *(superseded by 1281 of V119)* | **A `report` wait is dropped when the `workspaces` part says the agent is `done`** | The records cannot tell a report to review from done; Claude Code's list can |
| 1244 | Where is the merger's agent? | **First in Landing: merger · merge queue · `main`, at the engine's (2k+1)/6** | It acts on the queue, between you and it; the engine's spacing, not the spike's 0.60 |
| 1245 | The details card? | **A: Hive's card in normal mode's words. A group's loop, its plan or report or its turn's calls, its wires; jumps `↵` Terminal, `r` Review, `o` Thread** | The person's choice from three rendered options |
| 1246 | Live in the sidenav? | **Second in both modes; `liveListed` picks the page and its tooltip** | "Normal mode, or `liveListed`" is always true |
