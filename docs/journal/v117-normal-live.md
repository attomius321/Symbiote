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
- **The golden**, `test/live-golden.test.ts`, was committed first, on `main`'s code (`f328992`).
  It covers the 8 moments of `e2e/live-data.ts` at 1,828 and 1,016 px: `liveLayout`, `liveNodes`
  and `liveEdges`, 16 files, 511 KB. After the refactor it passes with no `-u`, with `CI=true` too.
  The 16 files are unchanged; its own diff since `f328992` is its import lines.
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
