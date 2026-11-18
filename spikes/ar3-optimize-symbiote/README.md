# AR3: where Symbiote's agents spend, and trials of the alternatives

The scripts behind `docs/plan/ar3-optimize-symbiote.md`. The counting scripts only read: a
repository's `symbiote/` folder (copy it first), Claude Code's transcripts (`~/.claude/projects/`)
and Symbiote's logs. Their outputs hold the person's records: write them to the ignored
`coverage/ar3/`, never to tracked files.

## Counting (no model runs)

From the worktree's root:

```sh
O=coverage/ar3; R=$O/records; C=2026-11-17T13:13:48Z     # the records' cut
mkdir -p $R/logs && cp -a /home/anton/projects/Symbiote/symbiote $R/symbiote \
  && cp -a /home/anton/projects/TestCase/symbiote $R/testcase && cp -a ~/.cache/symbiote/logs/*.jsonl $R/logs/
# every request, tool call, tool result size, prompt and attachment since 1 November
node spikes/ar3-optimize-symbiote/extract.mjs $O/sessions.jsonl 2026-11-01T00:00:00Z $C \
  -home-anton-projects-Symbiote -home-anton--cache-symbiote- -home-anton-projects-TestCase \
  -tmp-hv12 -tmp-hive -tmp-hv7a -tmp-hv10a -home-anton-hv6-graph
# each workspace joined to its transcripts, thread, calls, Hive steps and merges
node spikes/ar3-optimize-symbiote/load.mjs $R/symbiote $O/sessions.jsonl $R/logs 2026-11-01T00:00:00Z $C Symbiote $O/ws-symbiote.json
node spikes/ar3-optimize-symbiote/load.mjs $R/testcase $O/sessions.jsonl $R/logs 2026-11-01T00:00:00Z $C TestCase $O/ws-testcase.json
# the tables: by kind, effort, plan first, phase, next action; time; calls; context; merges; Hive
node spikes/ar3-optimize-symbiote/analyze.mjs Symbiote=/home/anton/projects/Symbiote TestCase=/home/anton/projects/TestCase $O/ws-symbiote.json $O/ws-testcase.json > $O/tables.md
# what the context carried: each request's dollars charged to what it held
node spikes/ar3-optimize-symbiote/context.mjs $O/sessions.jsonl $O/context-writers.json 'projects-(Symbiote|TestCase)-worktrees-(?!spike-ar3)'
# the writers' own test and check runs, timed to their results or notifications
node spikes/ar3-optimize-symbiote/checks.mjs $O/sessions.jsonl $O/checks.json
```

- `prices.mjs`: API list prices (Opus 5.5 $4 / $20, cache read $0.20; Sonnet 5.5's cache read
  $0.10, which AR1's table had at $0.20).
- `categories.mjs`: what a tool call was for (the check's parts, reads by kind of file, edits).
- `usage.mjs`: the subscription's windows, read as Symbiote reads them (main's built
  `usage.js`); exits 2 at or over a limit. The trial loops stop on it.

Traps met:

- Usage is counted once per message id; the transcripts' sums are 3.1 % under Claude Code's own
  `cost-state` (side requests such as away summaries write no assistant line).
- The reviewer's and the merger's `claude -p` runs keep no transcript: the reviewer's cost is in
  `hive/<branch>.jsonl`, the merger's nowhere.
- Symbiote's logs keep 14 days: merges before 4 November are in git only.
- A Hive workspace's plan is OK'd by Hive (`Hive OKs your plan…`), not the person.
- Writers edit files mostly through shell heredocs, not Edit: `load.mjs` counts a command that
  writes a file as an edit.

## Trial 1: replays of three merged workspaces

`trials/trial.mjs <case> <A0|A1|A2> <rep>` replays a merged workspace's brief, in a fresh clone
under `$AR3_TRIALS` (default `/home/anton/ar3-trials`: a reboot wipes `/tmp`). The clone is at the
workspace's base, has no remote, keeps no other ref (the person's `main` holds the original's own
fix), and gets its own `SYMBIOTE_CACHE_DIR`. The run is `claude -p` in `auto` permission mode, the start prompt Symbiote
gave the original (read from its transcript), and `--strict-mcp-config`. The cases are in
`trials/cases.json`:

| Case | Original | Its setup |
|---|---|---|
| B1 | `fix/classifier-own-answers` | a CLI fix, Opus high, $3.18, no plan |
| B2 | `feature/v99-picks-land-readable` | a viewer feature, Opus xhigh, $6.76, no plan |
| B3 | `feature/hv5-usage-pacing` | a Hive writer's first round, Opus xhigh, $19.21 |
| B4 | `feature/hv9b-issue-classifier` | a plan-first CLI feature, Opus high, $11.46 (`trials/handoff.mjs`) |

Arms:

- **A0**: today's setup, Opus at xhigh.
- **A1**: the same at high.
- **A2**: A0 plus two subagents passed with `--agents`, and words that tell the writer to use
  them, to run only the touched tests while working, and to run the whole check once at the end.
  - `explorer` on Sonnet: reads only, and answers with path:line references.
  - `checker` on Haiku: runs commands and returns only what failed.

`trials/handoff.mjs <case> plan|resume|fresh` runs B4: one plan, then the build in the plan's
session resumed as a fork (today), or in a fresh session given the written plan. A fork's
transcript repeats its parent's requests: count the build from the resume's start.

`trials/queue.sh <jobs file>` runs trial jobs two at a time and waits while a usage window is at
70 % or more; `trials/summary.mjs` and `trials/t2-summary.mjs` tabulate the results.

`trials/evaluate.mjs <case> <run dir> [--original]` judges a result three ways:

1. the merge's check (`pnpm install`, `pnpm check`, `pnpm build`, `pnpm test:e2e`) in a fresh
   clone;
2. the original branch's own changed test files, copied in and run against the result;
3. Hive's running reviewer, exactly as Symbiote runs it (main's built `hive-review.js`), Opus at
   high. Not done: Symbiote's confined rerun of each finding.

## Trial 2: the reviewer's model and effort

`trials/review.mjs <repo> <records> <branch> <model> <effort> <out>` reruns a recorded round-1 Hive
review on a fresh clone of the reviewed commit, with no later history. The prompt is rebuilt from the records: the
workspace's brief and base, the commit, and the check that passed. `trials/t2.sh` runs six of
TestCase's reviews at four settings: Opus high (the recorded setting, again), medium and xhigh,
and Sonnet at high.

Keep trial clones outside `/tmp` (a reboot wipes it), outside `~/.claude/` (Edit refuses it as
sensitive) and outside any folder with a CLAUDE.md. The first day's results, whose folders the
reboot took, are in `coverage/ar3/trials-day1.json`. Do not run them from a worktree's `symbiote view`: nothing here
starts Hive, Scout or Scribe, and nothing writes the person's `symbiote/`.
