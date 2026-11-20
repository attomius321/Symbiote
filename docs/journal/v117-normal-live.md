# Journal: V117 — Live in normal mode

[Index](../JOURNAL.md) · [Plan](../plan/v117-normal-live.md)

## V117a — Live's engine takes its mode (2026-11-20, branch `refactor/v117a-live-engine-mode`)

Live's engine draws whatever participants and stations a mode passes, through a `LiveSpec`
(`live/live-spec.ts`). Hive's values moved as they were into `live/hive-live-spec.tsx`, and
`LivePage` passes `HIVE_LIVE`. No normal-mode code. Decisions 1226–1229; the spike's 1218–1225
numbered in the plan.

**Learned**:
- **The engine held more of Hive than the build plan counted.** Measured on `main`: Hive's names
  in 7 engine files, and imports of Hive's modules in 9. Besides `clockWords` and `SaidLine`,
  these were `useSecond` (from `useLive.ts`), `routeHover` and `stationHover` (from
  `live-hover.ts`), `LIVE_SHARED`, 14 type names, the request's star (`LiveNodes.tsx:298`) and the
  keys' words ("Esc: Hive picked again"). The guard counts `import type` too: the engine owns the
  shapes it draws from (`LiveGroupIn`, the nodes' words, a said line, a hover card). Hive's modules
  keep their names for them as aliases at Hive's types.
- **Hive's tests call the engine about 100 times without a spec.** For their diff to stay import
  lines, `hive-live-spec.tsx` exports the engine bound to `HIVE_LIVE` under the old names
  (`liveLayout`, `pickOfNode`, `stepAlong`…). The engine's own functions take the spec first.
- **The core needs a type of its own.** Hive's pick never names Hive as a participant
  (`Exclude<LiveShared, 'hive'>`). Typed only by the participants, the canvas's `onPick` could not
  take Hive's `LivePick`. `LiveSpec<P, S, C>` names the core `C`, and a pick's participant is
  `Exclude<P, C>`: no cast.
- **The pick's kind is not its stored form.** In memory the core's pick is `{ kind: 'core' }`.
  The tab writes and reads `spec.storedCore`, so `{"kind":"hive"}` is kept as V112d kept it.
  `LivePage` had two checks of `shown.kind !== 'hive'`: TypeScript flagged both once the kind
  changed. They now compare with `HIVE_PICK.kind`.
- **Hive always draws an arc; the engine may not.** `arc` is optional in the group box. Hive's
  `LiveLayout` alias says each group has one, so `live-layout.test.ts` reads `a!.arc.path` as before.
- **A kept layout gives the same picture at V112a's moments.** Laying out each run's later moment
  with the earlier one's `kept` gives byte-identical files, so the golden compares them with the
  same 16 files rather than storing 8 more.
- **TypeScript does not catch a Hive import.** `workspaces/hive-live.ts` still re-exports
  `clockWords`, so `live-age.ts` importing it from there compiles. Only the guard fails.

**Verification**:
- **The golden**, `test/live-golden.test.ts`, was committed first, on `main`'s code (`36993d7`).
  It covers the 8 moments of `e2e/live-data.ts` at 1,828 and 1,016 px: `liveLayout`, `liveNodes`
  and `liveEdges`, 16 files, 511 KB. After the refactor it passes with no `-u`, with `CI=true` too.
  The 16 files are unchanged; its own diff since `36993d7` is its import lines.
- **The tests' diff:** `git diff main` of `live-card`, `live-flow`, `live-keys`, `live-layout`,
  `live-pick` and `live-view.test.ts` is import lines only. All 13 Live test files pass.
- **The guard**, `test/live-modes.test.ts`, passes (17 tests). It was shown failing once:
  `live-age.ts` importing `clockWords` from `../workspaces/hive-live.js` failed with
  "live-age.ts:6 imports ../workspaces/hive-live.js". A test of the check runs it on 12 lines of
  what it must find and what it must not.
- **The spec's switches**, `test/live-spec.test.ts` (9 tests), on a test spec with no Hive name:
  no tether, no arc, a participant drawn only while wired, regions of one and three participants,
  the core's pick and its storage, and Hive's stored pick read back.
- **e2e:** `git diff main -- packages/viewer/e2e` is empty. `live`, `live-card`, `live-page` and
  `live-run` pass: 30 tests.
- **The full run:** `pnpm check` passes (313 files, 4,427 tests), and so does `pnpm build`.
  `pnpm test:e2e` ran twice, with 559 of 560 viewer tests passing each time. A different test
  failed in each run, both on pages this branch does not touch:
  - `title-bar.spec.ts:171`: the Issues card measured 480 px wide instead of 1,016.
  - `first-view.spec.ts:105`: a diff's Graph node was not found in 15 s.

  Each passes 3 of 3 alone. The nexus e2e, which the viewer's failure stops `test:e2e` before,
  passes 32 of 32 run on its own. These two tests have not been run under load on `main`.

Not verified: a real Hive run on the built page (the e2e specs `live-run` and `live-page` drive the
fake agent on the real stream).

## V117b — Normal mode's Live wires, a stream part of their own (2026-11-20, branch `feature/v117b-normal-live-wires`)

`/api/events` sends a `normal` part: take A's wires (decisions 1218–1225), the open workspaces'
live turns and the merge queue's `keptFrom`, made from the records normal mode already writes.
New files: `core/normal-live.ts` (types only), `cli/normal-live-wires.ts` (pure),
`cli/normal-live-read.ts`; registered in `events.ts`, `server-context.ts`, `command-view.ts` and
one line of `server.ts`. The viewer is not touched. Decisions 1230–1237.

**Learned**:
- **The proofs drew a message only while it was unanswered.** At a-3 the records hold two
  messages to Nucleus within two minutes: "Yes" at 09:36:04, answered at 09:36:28, and one at
  09:36:35. At a-4 one at 09:39:30 was answered at 09:40:08. The proofs draw the unanswered one
  only, as the spike's model did (its receiver still in a turn). A message to an agent now stays
  two minutes or until the agent's next report (decision 1236).
- **An Approve is already on the canvas as its merge.** At a-4 and a-5 an Approve was given within
  two minutes (09:39:50, 12:35:39, 12:35:53), and each queued its merge at once. The proofs draw
  the queue's relation, not the Approve (decision 1237).
- **Two of a-1's five turns were started by a background task**, not by the person:
  `feature/hv2-hive-runner` (09:39:11) and `fix/git-right-click-on-commit` (09:41:59) woke on a
  `<task-notification>`. AR2's labeller already tells them apart; the part says `by: task`.
- **The first prompt of a session started by Symbiote is its brief**, whatever its text. The
  latency run's first appended "message 0" was labelled `start` and made no wire: the run seeds
  a brief first. The labeller is right; a test harness must start a thread as Symbiote does.
- **A question's own call starts as it is asked.** In the records an `AskUserQuestion`'s start is
  written 1 ms before its `asks` entry and its end 24 s later, at the answer. The read takes only
  the activity file's time, so a call within a second of the ask does not answer it.
- **Rewinding the merge queue to a moment needs its steps' times.** `merges.json` keeps each
  entry's final state. The fixtures' files are rewound by `queued`, `check.started` and `updated`;
  before 19 November 08:43 the file keeps no merge at all.
- **A sent note's digest is its message's.** Cutting a prompt's text in the fixtures broke AR2's
  match of Nucleus's and the merger's messages; the fixture maker makes each note's digest again
  from its cut message.
- **The read is mostly listing the records.** A warm read is 8 ms, 7.5 of them `readdir` and
  `stat` of the 230 workspace records (11 open). Skipping finished records' stats would save most
  of it; not done, the bar is 20 ms.

**Verification**:
- **The five moments**, `normal-live-wires.test.ts`: the part read by `normalLiveService` from
  `test/fixtures/normal-live/` (the records rewound to each second, no brief, email or home folder)
  equals the wires of proofs a-1 to a-5. Two times differ from a proof by a second: a-2's report at
  18:24:22 (the proof's "6:07" rounds it), a-3's start at the call's end, 09:37:03 (the proof drew
  the record's `created`). 15 tests.
- **The five traps**, each shown failing with its handling removed (then restored):
  - prompts' origin unchecked: 3 tests fail (the trap's, a-1, a-3);
  - both copies of a Nucleus call counted: 2 (the trap's, a-3);
  - no quiet rule: 4 (the trap's, a-3, a-4, a-5: `feature/v112e-live-page` "in a turn" since
    17 November);
  - Confirms unpaired: 4 (the trap's, a-2, a-3, a-4);
  - merges queued after now kept: 1 (the trap's).
- **The guard**, `packages/cli/test/live-modes.test.ts` (5 tests), shown failing once: an import
  of `WIRE_MS` from `./live-wires.js` in `normal-live-wires.ts` failed with
  `normal-live-wires.ts:2 ./live-wires.js`. A test of the check finds type, re-export and dynamic
  imports.
- **events.test.ts**: 6 new tests (the mappings, a thread write never yields `hive`, `normal` sent
  on its own while `hive` reads for 300 ms, read at once on another process's thread line while
  Claude Code's list takes 400 ms, read on both pings). Two existing assertions changed, each by
  `normal: null` in the whole first state: `events.test.ts:146`, as the person agreed, and
  `server.test.ts:5390`, which the plan missed. `git diff main` of both test files adds lines only,
  but for that one line of `server.test.ts`.
- `live-wires-real.test.ts` and `hive-live.test.ts` pass with no change (`git diff main` empty).
- **The read on this repository's records** (read only, built `dist`, 100 warm reads, three runs):
  median 8.1–8.7 ms, p95 11.1–12.3 ms, cold 34–36 ms.
- **A real `symbiote view`** (this branch's build, its own cache, a scratch repository with one
  open workspace): a typed prompt appended to the thread every 1.5 s reaches the page as a
  `normal` change in 37 ms (median of 50; p95 38, max 38).
- **The full run:** `pnpm check` passes (315 files, 4,453 tests), and so does `pnpm build`.
  `pnpm test:e2e` passes: 560 of 560 viewer tests, 32 of 32 nexus. `git diff main --
  packages/viewer` is empty.

Not verified: a page drawing the part (V117c), and the part on a real Nucleus start or merge as it
happens; the moments are replayed from the records.

## Fix — a mark made before the saved review arrives no longer writes over it (2026-11-20, branch `feature/v117b-normal-live-wires`)

The merge check of `e25503d` failed one e2e test, `review-progress.spec.ts:225` (fix/early-marks):
the saved mark `square` was lost, "3 of 5 symbols reviewed" where 4 were. Not V117b's: on `main`
(`eb0f120`, built from `git archive`) the test failed 8 of 15 runs alone, on this branch 10 of 15.
The person asked for it fixed here.

**Learned**:
- **The early save raced the load it was meant to wait for.** A file viewed before the saved
  review arrived was saved at once (`PUT`). When that write reached the server before its read of
  the saved marks, the read returned the early mark alone, and `withEarlyMarks` had nothing left to
  keep. The test holds the read in the browser, so the write usually won.
- **The server store now holds a save while that name's load is on its way** (`src/diff/store.ts`).
  Once the load ends, the page saves the saved and the early marks together, and that newer value
  replaces the waiting one; a value nothing replaced goes then. Drafts (`withEarlyEdits`) had the
  same race and take the same path.

**Verification**:
- `test/store.test.ts`: three new tests (a save waits for its name's load, then is replaced; sent
  once the load ends; another name's save is not held). The first two failed before the fix.
- `review-progress.spec.ts:225`: 15 of 15, then 40 of 40 runs pass (`main`: 7 of 15). Its file
  passes whole.
- `pnpm check` (315 files, 4,456 tests), `pnpm build` and `pnpm test:e2e` (560 viewer, 32 nexus)
  pass.

## V117c plan — the normal-mode page (2026-11-20, branch `feature/v117c-normal-live-page`)

Planned with plan first; the person's OK on 2026-11-20 with three answers: the details card's
option A, the engine's two changes, and the one Live spec test moved.

**Learned**:
- **The engine fixes the tab's two storage keys** (`live-pick.ts:123`, `live-view.ts:50`), and
  `LiveCanvas` writes them itself. Normal mode cannot have keys of its own without the engine
  taking them from the spec (decision 1239).
- **The engine's wire ageing takes only Hive's wire type** (`live-age.ts`): made generic, types
  only (1240).
- **The brief's two goals met in one test.** `live-page.spec.ts:61–73` asserts Hive's page in
  normal mode with no Hive workspace, exactly what V117c changes; `targets.spec.ts:67` and
  `page-frame.spec.ts:164` too. The person chose to move that half to the new spec.
- **Hive's e2e moments run in normal page mode** with the `hive` part on: the route reads the
  part's `on` as Hive's page does (1238).
- **"Normal mode, or `liveListed`" is always true.** Live is listed in both modes (1246).
- **The details card, drawn first.** Three options over a real `symbiote view` page at the spike's
  09:41 moment: the sidenav, head and card classes real, the canvas the spike's take A in an
  iframe at the canvas card's size, the plan and calls the records' own. 17 screens, 2,560 and
  1,440 px, both themes (`packages/viewer/coverage/normal-live-card/`, ignored). The person chose A.

**Verification**: the plan only; nothing built.

## V117c — the normal-mode page (2026-11-20, branch `feature/v117c-normal-live-page`)

Take A in normal mode: `src/normal-live/` drawn by Live's engine with normal mode's spec, picked at
`/live` by `live/LiveRoute.tsx`. The engine takes the tab's keys from the spec and ages any mode's
wires (the person's OK). Decisions 1238–1246.

**Learned**:
- **The route needs the `hive` part, not only the page's mode.** Hive's e2e moments run in normal
  page mode with the part on; a route by `useHive()` and `liveListed` alone drew normal mode's page
  for `live-page.spec.ts`' head test. The route draws nothing until the list and the part are read.
- **A review cannot be a shell jump.** `/review/<branch>/` is a page loaded anew; the shell's
  `open` routes it to the Overview. `r` is the page's own key (As built).
- **The moments order by start, not by name.** Two expectations written from the replay's
  alphabetical lists failed on the canvas, which was right: slot order is start order (1241).
- **At 1,440 px a station's fact holds about 7 characters**, as Hive's does: "2 commits" and
  "ready · 0:27" are cut, Hive's "passed · 7 s" too. The check's fact became its step's name.
- **"Not kept for this day" was wrong in a repository that never merged** and cut at 1,440 px:
  "nothing kept" and "none kept" (As built).
- **The foot holds two hints at 1,016 px**, as Hive's: a third (`y`) pushed it past the canvas.

**Verification**:
- `test/normal-groups.test.ts`, 19 tests on the five moments, written first (red: no module):
  the groups and their order, a landing's 30 s, Hive's workspaces left out, every station at a-2,
  a-3, a-4 and a-5, Plan dashed, the line, the report-or-done drop, the figures, the You disc, a
  Confirm, the queue, `main` and the merger, the wires' words, the card at a plan, at work, at a
  report, You's and the queue's. Fixtures: `test/fixtures/normal-live/<moment>.json` by its
  `make.mjs`, the `normal` part read by V117b's reader over V117b's records; the parts equal
  V117b's goldens (0, 2, 2, 3 and 4 wires).
- `test/live-spec.test.ts`: two modes' keys apart, red before the engine change. Hive's goldens
  pass with no `-u`; the 15 Live test files pass; `live-view.test.ts`' diff is its import lines.
- **The guard**, `test/live-modes.test.ts`: its two checks pass, and each failed once on a stray
  import: `normal-live/normal-groups.ts:6 imports ../live/live-words.js`, and
  `live/LivePage.tsx:12 imports ../normal-live/NormalLivePage.js`. The route's rule has its test.
- **e2e**: `normal-live.spec.ts`, 14 tests over `normal-live-data.ts`. `live`, `live-card` and
  `live-run` pass unchanged; `live-page`'s first test lost its normal-mode half (now
  `normal-live.spec.ts`' last), the only diff of `e2e/live*.spec.ts`. `targets.spec.ts` visits the
  page and picks a group at three text sizes; `page-frame.spec.ts` measures it, and both modes at
  2,560 px. These seven specs: 61 pass.
- **Beside the proofs** (`NORMAL_LIVE_SHOTS`, a-1 to a-5 at 2,560 and a-1440-several and -merge,
  both themes, 14 screens): every group, station state, wire and chip of the proofs is drawn. The
  differences:
  - the engine's region labels (Start, You, Landing) and arrows on the spine; its spine sits at
    its fixed height, the groups above it;
  - Landing's participants at the engine's spacing, 0.72, 0.83 and 0.94 of the width, the merger
    first (1244), where the spike drew 0.60, 0.74 and 0.88;
  - the check's step is `install` (1 of 4), where proof a-4 says `check`: V117b's fixture of the
    queue's file keeps no step, so the first command is the one running;
  - Work done says commits ("2 commits"), where the spike counted reports: the list has commits;
  - the agent's line at 09:41 says "thinking" (no call ran at that second; the proof drew the last
    call) and its clock is the turn's (8:03), not the call's (0:13): the list carries no call's start;
  - Nucleus says "answered", where the proof said "waits for you" for a Nucleus between turns;
  - a chip's age under a minute is "27 s" (the engine's words), the proof's "0:27";
  - the foot's legend is the engine's five tones, the proof's three;
  - the head's line leaves out the repository's name;
  - a-1 says "nothing kept" and "none kept" (As built).
- **The audit**: every state at 1x, both themes, 2,560 × 1,360 and 1,440 × 900, 24 screens (You's
  card; a plan, a working group, the queue, Nucleus and `main` picked; the merger at a-5; a report
  at a-2; a hover; the sidenav's tooltip; no workspace). Two fixes came from it (Learned).
- **Cost** on a real `symbiote view` (the e2e harness, its real stream, 2,560 px, 10 rounds): first
  paint, navigation to the first group drawn, 113–206 ms as the groups went from 1 to 10 (median
  164; Hive's V112c: 137–175); a plan's line appended to a thread to its wire drawn, 47–56 ms
  (median 50; V117b's part leaves the server 37 ms after the line).
- `pnpm check` (316 files, 4,481 tests), `pnpm build`. `pnpm test:e2e`: 575 of 577 viewer tests,
  the two failures this branch's: `shell.spec.ts:60` and `workspace-history.spec.ts:110` count the
  sidenav's links by place, and Live is now second in normal mode. Both now say so; their two files
  pass (16 tests). The nexus's 32 of 32.

Merged into main (2026-11-20).
