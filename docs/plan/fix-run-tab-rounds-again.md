# Fix — The Run tab after Hive goes on again: the new run's rounds clean, the earlier runs folded

[Index](../PLAN.md) · Found by the person in Hive mode, and by [HV12's real runs](../journal/hv12-issue-loop-real-run.md)
("Also seen, no fix planned", both entries)

**Status:** merged into `main` on 2026-11-16 (built 2026-11-16).

**Kind** fix · **Branch** `fix/run-tab-rounds-again` · **Size** M · **Depends on** V92, HV4, HV5, HV8

## The brief

**What happens**: in Hive mode, after 3 rounds, round 1 starts again, but the newest row on the
Run tab still says the last round failed. Hive counts rounds from 1 again with nothing marking a
new run: at the person's message to a stopped workspace (`roundsAgain`, `hive-round.ts`) and when
a landing sends the writer back to merge the target in (`landingFailed`, `round: 1`). A check and
a review keep only their `round`. The Run tab keys rounds by that number alone (`runRounds`,
`run-timeline.ts`): it draws rounds 1 to the highest number ever seen, so after a restart rounds 2
and 3 are the old run's, drawn above the new round 1, and the newest row says "Check failed".
HV12 noted the same root ("the Run tab of a restarted workspace draws one round") and two more
faults: the writer's time counted the wait for the person's merge ("Round 1 18:46 – 19:02" for
turns of 19.5 s and 12.3 s), and a queue landing listed `main`'s merge of another workspace among
the writer's commits ("842c371 Merge feature/2-…").

**Done when**: after a restart the newest row is the current run's round, the earlier run folded
to a line; the same after a landing sent back; the writer's time leaves out the wait; a merge of
the target in is one line, not the other workspace's commits. Old records still draw.

## Reproduced

`packages/viewer/test/run-timeline.test.ts`, "after a restart, the newest row is the new run's
round 1": a detail of 3 rounds whose checks failed, then the person's message and round 1
writing. On `main`, `runRounds` returns rounds 3, 2, 1, round 3 first with "Check failed".

## Design

- **The record keeps its run.** `HiveFile.run` is 1 at the start (`firstRecord`); each check and
  each review records the run it ran in. `roundsAgain` and `landingFailed` count it up, but only
  when the run has a check or a review: the person's messages before anything ran start no new
  run (a real record, `feature/hv3-running-reviewer`, has 7 `rounds-again` for 3 checks). The ending run's end goes in `HiveFile.runs`: when, by the person's message (after a
  stop, with the stop's note) or by a landing sent back (with its outcome).
- **A record before it is split by its events.** With no `run`, `splitRuns` (`hive-runs.ts`, pure)
  reads `symbiote/hive/<branch>.jsonl`: each `rounds-again` and each `hive.land` message is a
  restart; a check is placed by its `started` (since 693), else by its `check` event's time; a
  review by its `review` event's time. The detail answers the split; the record is written only at
  its next restart, from the same split, so its numbering never changes.
- **The Run tab draws runs.** `runTimeline` gives the current run's rounds, as `runRounds` did,
  and each earlier run with its rounds, its end in words and its failed landings. The tab draws
  the current run open and clean; each earlier run folds to a line under it ("Run 1 · Stopped
  after 3 rounds · check failed · 13:01"), opening to its rounds, each a line again. A failed
  landing shows with its run. The stop's panel already shows only while the step is `stuck`.
- **The writer's time ends where it worked.** A round's writer starts at the latest of its run's
  start, the round before's end, and `wrote`: when the writer took Hive's message (`deliver`,
  after the pacing gate) or was started (`startHeld`, past a pause), or the person's message.
  Each check keeps its round's `wrote`.
- **A round's commits are the writer's own.** The changes read marks merge commits (`merge`) and
  the commits off the branch's first-parent line from its tip (`side`: brought in by a merge).
  The writer lists its own; its merges are one line, "merged main in, with 1 of its commits".

## Decisions

1141–1145 were given by the brief; free on `main` and every branch on 2026-11-16 (1128 the
highest used). 1145 is not used.

| # | Question | Decision | Why |
|---|---|---|---|
| 1141 | How does Hive mark rounds started again? (extends 795 and 769) | **A run: `run` in Hive's record, 1 at the start, one more at each `rounds-again` and each landing sent back once the run has a check or a review; each check and review records its run; each earlier run's end in `runs` (when, by the person's message or a landing, after a stop with its note, the landing's outcome). A record before has none: it is split by the restarts in its events, a check by its start or its event's time, a review by its event's time; read so by the detail, written so at its next restart** | Rounds count from 1 again with nothing else to tell them apart. A run with nothing in it says nothing: the person's messages before a check are no run of their own (7 restarts for 3 checks on one real record) |
| 1142 | How does the Run tab draw earlier runs? (extends 861) | **The run Hive is on is drawn as before, its round open, the others a line each; each earlier run is one line under it: Run N, how it ended (Stopped after 3 rounds, Sent back after 2 rounds, Started again after 2 rounds), its last round's verdict or why, and when its last round ended. Opened, its rounds, each a line that opens, and the landings that did not land in it** | The newest row is always the current run's. An earlier run is history: one line says how it ended, and nothing of it is lost |
| 1143 | Where does a round's writer start? (replaces V92's round start for the writer's time) | **At the latest of its run's start, the round before's end, and `wrote`, recorded on its check: when the writer took Hive's message (after the pacing gate), was started (past a pause), or got the person's message** | The round before's end counted the wait for the person's merge and any pause as the writer's: "18:46 – 19:02" for turns of 19.5 s and 12.3 s |
| 1144 | Which commits are a round's writer's? (extends 862) | **Its own: the changes read marks a merge commit (`merge`) and a commit off the branch's first-parent line from its tip (`side`: brought in by a merge). A round lists the writer's own commits and their lines; its merges are one line, "merged main in", with how many commits they brought** | A merge of the start branch brought another workspace's landing into the writer's list ("842c371 Merge feature/2-…"). Lines of a merge are main's, not the writer's |

## As built

As designed. Not changed: the kept tests of a review stay in `r<round>/` beside the record, so a
new run's round 1 writes over an earlier run's round 1 tests; the Run tab reads them by round.
The side card's commit list stays every commit of the branch.
