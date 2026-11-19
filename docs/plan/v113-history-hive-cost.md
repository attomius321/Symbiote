# V113 — A Hive workspace's total cost in History

[Index](../PLAN.md) · [Journal](../journal/v113-history-hive-cost.md)

**Status:** building (2026-11-19), on branch `feature/history-hive-cost` (the workspace's, from
`main` at `bade009`).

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
| 1200 | How History says it | **`$12.34` when every part is known, `≥ $3.30` with the unknown named otherwise, "cost not known" with nothing known; the split in the tooltip of the row and the card** | One number a row; the split where one asks for it |

**Not in V113**: normal-mode workspaces' costs; Hive's budget and pacing; the Overview.
