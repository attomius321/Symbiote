# V113 — A Hive workspace's total cost in History

[Index](../PLAN.md) · [Journal](../journal/v113-history-hive-cost.md)

**Status:** merged into `main` on 2026-11-19; built (2026-11-19), on branch `feature/history-hive-cost` (the workspace's, from
`main` at `bade009`); waits for its merge.

**Problem** (asked: "a finished workspace that Hive drove shows its total cost in dollars: the
writer plus the reviewer's rounds"). History (V77) lists 219 finished workspaces and says nothing
of what a Hive workspace cost. What is recorded, in this checkout's `symbiote/` (2026-11-19):

| What | Measured |
|---|---|
| Hive records (`symbiote/hive/`) | 14, all of finished workspaces, finished 2026-10-31 to 2026-11-02 |
| With `spent` (HV7a's writer count) | 0: all older than HV7a |
| With a review cost | 8; `feature/hive-pull-requests` 8 reviews, $18.02 |
| Reviews without a cost | `unavailable` (the sandbox missing: no model call) and none `failed` here |
| Writers' transcripts named by their threads | 13 of 14 still on disk (1–10.6 MB each, no subagents); `chore/check-timeout-comment`'s thread names none |
| Transcripts with Claude Code's `cost-state` | 13 of 13; every message `claude-opus-5-5` (or `<synthetic>`) |

Claude Code deletes a transcript 30 days after its last change (`cleanupPeriodDays`): from about
2026-11-30 these writers' costs could no longer be read. A cost read from the transcripts on each
History read would vanish then.

**Goal**: a finished workspace with a Hive record shows its total in dollars on its History row
and in its card's facts, with the split (writer, reviews) in their tooltip. A part not known is
said to be unknown, never $0. A normal-mode workspace shows nothing new. History's read stays fast.

## Where the writer's cost is kept

- **At Clean up** (`clean` in `workspace-lifecycle.ts`), for a workspace with a Hive record and a
  Claude Code writer: the writer's spend is read from its transcripts (`writerTranscripts` over its
  whole thread, `transcriptSpend`) before its sessions are removed, and written into the
  **workspace record** as `spent: { writer?, at }`. When nothing is read, `spent.writer` falls
  back to the Hive record's `spent.writer` (Claude Code's count at the last turn end Hive saw);
  with neither, `spent` has no `writer`: not known.
- **Not in the Hive record**: Hive's runner writes that whole after each step from the copy it
  read, and its list holds finished workspaces still at `writing`; a field written beside it can
  be lost. Nothing writes a finished workspace's record but Clean up.
- **Workspaces finished before V113**: History's read fills `spent` in, once, by the same rule.
  After that History reads records only. The reader is kept by the service and reads a transcript
  again only when its size or time changed.
- **The reviews' part** is already kept: each review's `cost` in the Hive record.

## What counts

- **Writer**: Claude Code's count, else the transcript at list prices (HV7a's `transcriptSpend`).
  A Codex writer counts no dollars: its part is not known, and the tooltip says why.
- **Reviews**: each review's `cost`, summed. A review `unavailable` without one made no model call
  and adds nothing; any other review without one leaves the reviews' part not wholly known.
- **Total**: shown as `$12.34` only when every part is known; otherwise `≥ $3.30`, the known parts,
  with the unknown named; "cost not known" when nothing is known.

## Wire and viewer

- core: `FinishedWorkspace.hive?: FinishedHiveCost` — `writer?`, `writerUnknown?`
  (`'codex' | 'unread'`), `reviews`, `reviewed`, `unpriced`. Absent for a normal-mode workspace.
- cli: a pure `hiveCostOf(workspace, hiveRecord)` (`workspace-history.ts`); `history()` reads the
  Hive records once (`readHives`) and fills old records in.
- viewer: a pure `costWords` (`history.ts`): the row's words, the card's, the tooltip. The row's
  facts end with the total, the card's facts with "spent …"; both carry the split as a `tip`.

## Verification

1. **Unit, red first**: `hiveCostOf` per case (Claude, Codex, writer not read, `failed` and
   `unavailable` reviews without a cost, normal mode); Clean up writes `spent` for a Hive
   workspace from a transcript with a `cost-state` line, nothing for a normal one; History fills
   an old record in once (the transcript deleted after, a second read still has it); `costWords`
   per case.
2. **e2e**: `workspace-history.spec.ts` with Hive records: the row and the card show the total,
   the tooltip the split; an unknown writer says so; a normal row shows no cost.
3. **Real records, on a copy**: this checkout's `symbiote/` copied into a scratch repository (its
   own cache): the 14 totals checked by hand; the first History read (filling in) and later reads
   timed against `main`'s.
4. **Viewer**: `viewer-check` on History in both themes.

**Risks**

| Risk | Mitigation |
|---|---|
| The first read after the update reads ~70 MB of transcripts | Once only; measured; moved off the answer if over ~1 s |
| A total that looks exact but is not | `≥` and the unknown named; the tooltip says list prices |

## Milestones

| # | Milestone | Output |
|---|---|---|
| V113 | The cost kept at Clean up, filled in for older ones, shown on History's rows and cards | this branch |

**Decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1197 | Where a finished Hive workspace's writer cost is kept | **The workspace record's `spent: { writer?, at }`, written at Clean up from the writer's transcripts, else Hive's last `spent.writer`; `writer` absent: not known** | Transcripts go after 30 days; Hive's runner writes its record whole and could drop a field; a finished record is written by Clean up alone |
| 1198 | Workspaces finished before 1197 | **History's read fills their `spent` in once, by the same rule; then it reads records only** | The 13 readable transcripts go from about 2026-11-30; a read per History read would cost ~70 MB each time |
| 1199 | What the cost counts | **The writer (Claude Code's count, else list prices; a Codex writer not known) plus each review's `cost`; an `unavailable` review without one adds nothing, any other without one is not known** | Precise beats complete: a missing part is never $0 |
| 1200 | How History says it | **One figure on the row, in the agent's place, and in the card's facts: `$12.34` when every part is known, `≥ $3.30` otherwise, `cost ?` with nothing known; the tooltip a head (`Cost ≥ $3.30`, `Cost not known`), a line per part with what is not known and why (the writer's agent named there), then "At list prices"** | At 1,440 px a cost beside the agent cut a Hive row's branch to one or two letters, and words in the card's facts cut its branch to `chore/…` (As built) |

**Not in V113**: normal-mode workspaces' costs; Hive's budget and pacing; the Overview.

## As built (V113)

- **The row's cost takes the agent's place** (decision 1200). Beside the agent, `$47.19` cut a
  Hive row's branch to `feature/…` and `cost not known` cut `chore/check-timeout-comment` to `c…`
  (screenshots on this checkout's 219 records at 1,440 × 900, 1×). In the agent's place the branch
  keeps more than `main`'s room (`feature/hive-pull-reque…` against `feature/hive-pull-…`); the
  writer's line in the tooltip names the agent.
- **The card's fact is the row's figure**, not "cost ≥ $0.75, the writer's not known": the words
  cut the card's branch to `chore/…`. What is not known, and why, is in the tooltip of both.
- **A writer's spend is the sum of every transcript its thread names only when each is still
  there** (`writerSpent`): a sum with one gone would look exact and be low. One there with no
  usage costs nothing. With one gone, Hive's `spent.writer` is used, else not known.
- **Who counts as driven by Hive**: a Hive record of the branch, not the record's `hive: true`.
  `chore/check-timeout-comment` has a Hive record and no `hive` flag (it predates the flag).
- **The fill-in writes from History's read**: the first read after the update writes `spent` into
  each finished Hive workspace's record not yet holding one (14 here). Codex workspaces get none:
  their part is never known.

**Results.**

- **Real records** (a copy of this checkout's `symbiote/`: 223 records, 219 finished, 14 Hive
  records; the branch's and `main`'s builds on the same copy, each read 6 times a run, 3 runs):

  | Build | First read | Later reads |
  |---|---|---|
  | `main` | 85–90 ms | 46–56 ms |
  | V113, first run (fills in 14 records, ~70 MB of transcripts) | 425 ms | 74–86 ms |
  | V113, after | 94–95 ms | 53–63 ms |

  About 5 ms more a read once filled in (the 14 Hive records read). The fill-in ran once, under
  the 1 s at which it would have moved off the answer.
- **The 14 totals**: 13 writers read from their transcripts, each equal to the newest
  `cost-state` (`feature/hive-pull-requests` $29.18 + 8 reviews $18.02 = $47.19;
  `feature/hive-honeycomb-background`'s two transcripts $0.62 + $20.66 = $21.28, + 1 review
  $2.22 = $23.50). `chore/check-timeout-comment`: its thread names no transcript, no review:
  `cost ?`. `feature/hive-live-progress`: 2 reviews `unavailable` without a cost add nothing.
- **Tests**: `workspace-history.test.ts` (cli, 9 new: the derivation, the writer's spend kept,
  History's fill-in once, a writer not known), `workspaces.test.ts` (Clean up keeps the spend,
  read before the sessions are removed; none in normal mode), the viewer's `costWords` per case,
  and `e2e/workspace-history.spec.ts` (three Hive records and a normal one; one filled in from
  its writer's transcript through the served view).
