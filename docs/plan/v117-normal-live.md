# V117 — Live in normal mode

[Index](../PLAN.md) · [Journal](../journal/v117-normal-live.md) · [The design](../../spikes/normal-live-design/README.md)

**Status:** V117a built (2026-11-20), ready for review, on branch
`refactor/v117a-live-engine-mode` (the workspace's, from `main` at `22248d1`); the person's OK on
2026-11-20 ("gO"). V117b and V117c are later workspaces.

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

As the design's build plan says (`spikes/normal-live-design/README.md`, "V117b"): new files only
(`core/normal-live.ts` types, `cli/normal-live-read.ts`, `cli/normal-live-wires.ts`), registered
in `events.ts`, `server-context.ts` and `command-view.ts`; goldens at the spike's five moments, the
spike's five traps as tests, and `packages/cli/test/live-modes.test.ts` keeping `normal-live-*` and
Hive's wires apart. The viewer is not touched.

## V117c · The normal-mode page

As the design's build plan says ("V117c"): `src/normal-live/` (the page, `normal-live-spec.ts`,
the groups, the words, the part's hook, the details card, its stylesheet) and `live/LiveRoute.tsx`,
which picks the page by mode. The sidenav lists Live in normal mode. `live-modes.test.ts` grows two
checks: `src/normal-live/` imports only the engine's files of `src/live/`, and `src/live/` imports
nothing of `src/normal-live/` but `LiveRoute.tsx`. To decide in V117c's plan: the tab's storage
keys (`symbiote-live-view`, `symbiote-live-kept` are Hive's today) and the You disc's rule.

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
