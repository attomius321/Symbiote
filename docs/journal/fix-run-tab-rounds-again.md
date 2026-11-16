# Journal: Fix — The Run tab after Hive goes on again

[Index](../JOURNAL.md) · [Plan](../plan/fix-run-tab-rounds-again.md)

## Fix — a run in Hive's record; the earlier runs folded, the writer's own time and commits (2026-11-16, branch `fix/run-tab-rounds-again`)

Asked: in Hive mode, after 3 rounds, round 1 starts again but the last round still says failed.
HV12's runs noted the same root and two more faults of the Run tab: the writer's time counted the
wait for the person's merge, and a queue landing listed another workspace's merge among the
writer's commits.

**Learned**:
- **Nothing told one run's round 1 from another's.** A check and a review kept only `round`, and
  `runRounds` drew rounds 1 to the highest number ever seen: after a stop at 3 and the person's
  message, rounds 3 and 2 were the old run's, above the new round 1. The failing test showed the
  person's exact screen: `[3, 'Check failed'], [2, …], [1, 'In progress']`.
- **Most restarts start nothing.** `feature/hv3-running-reviewer`'s events have 7 `rounds-again`
  for 3 checks: four between its first and second check, three between its second and third. A
  run is counted only once it has a check or a review; counting each restart would number 8 runs
  where 3 ran.
- **The events are enough to split an old record.** Every check and review has an event, in the
  record's order, and every restart has one (`rounds-again`, or the `hive.land` message after a
  `land-failed`). A check since 693 has its start too. The stop's note is the `stuck` event before
  the restart; a `rounds-again` before 1084 has no `after`, and the `stuck` event says it.
- **The writer's start is known where Hive sends its message.** `deliver` passes the pacing gate
  before it sends, so the time it sends is past any pause; `startHeld` likewise. The round
  before's end, used before, counted the person's merge wait and any pause.
- **A merge's commits are told by first parents.** The changes read already had each commit's
  parents (`commitDetails`); walking first parents from the tip marks the branch's own line, the
  rest came in by a merge. Before landing, main's commits are below the fork point and not listed;
  once landed, the changes read from where the workspace started, and they are.

**Fixed**: Hive's record keeps `run`, `runs` and `wrote`; each check and review its `run`, each
check its `wrote` (`hive-round.ts`, `hive-checking.ts`, `hive-reviewing.ts`, `hive-writing.ts`).
`hive-runs.ts` splits a record before by its events (`splitRuns`, pure) and counts the next run
(`nextRun`); the detail answers the runs (`hive-workspace.ts`). The changes read marks `merge` and
`side` (`workspace-changes.ts`). `runTimeline` (`run-timeline.ts`) gives the current run's rounds
and the earlier runs; `HiveRunTab.tsx` folds each earlier run to a line; the writer says a merge as
one line (`RoundItems.tsx`, `mergeWords`). Decisions 1141–1144.

**Verified**:
- Failing first: `run-timeline.test.ts` (the newest row after a restart; a landing sent back; a
  pause; a merge as one line), `hive-runs.test.ts` (an old record split by events modelled on
  `feature/hive-pull-requests`' and `feature/hv3-running-reviewer`'s), `hive-runner.test.ts` (the run counted at the cap's restart and
  at a conflict sent back, not at a stop with nothing run; an old record's detail split, the
  record not written), `workspaces.test.ts` (a merge of main and the commit it brought, before
  and after landing).
- `pnpm check`: 4,093 tests pass. `pnpm build` passes.
- `pnpm test:e2e`: 512 viewer and 32 nexus tests pass. `hive-pages.spec.ts` has a restarted workspace: the new
  round alone and clean, no stop panel, the merge one line, Run 1 one line that opens to its
  rounds.
- The Run tab on the restarted workspace at 1440 × 1000, both themes (the e2e records; the
  sidenav and head are the list's mock, still stopped): the folded run reads "Run 1 · Stopped
  after 3 rounds · check failed", the merge row has the merge icon.

**Not verified**: a real Hive run restarted after this change (the runner's tests drive the real
runner with a fake Claude Code).

### Screenshots

![Run tab, restarted, dark](../images/fix-run-tab-rounds-again/run-restarted-dark.webp)
![Run tab, restarted, Run 1 open, light](../images/fix-run-tab-rounds-again/run-restarted-open-light.webp)

Merged into main (2026-11-16).
