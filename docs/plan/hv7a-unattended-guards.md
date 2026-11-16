# HV7a — Hive's guards before unattended starts: the budget from the first turn, Hive off stops what writers started, trust said before a start

[Index](../PLAN.md) · [Journal](../journal/hv7a-unattended-guards.md)

**Status:** merged into `main` on 2026-11-15 (built 2026-11-15), on branch `feature/hv7a-unattended-guards`
(the workspace's, from `main` at `d661b62`); the person's OK given with the brief ("after the
plan go with recommendation").

**Problem** (the brief: "HV13 starts work while no one watches the first turn"). Decision 1033
puts three of [HV7](hv7-steadier-loop.md)'s parts before HV13's label watch. The graph runs of
2026-11-02 measured each:

| What the runs found | Measured |
|---|---|
| The budget is blind until a session stops (HV7, found 1) | `cost-state` first written at 36, 71, 94 and 94 min; $8.76–$26.04 spent by then; HV5's writer: never |
| Hive off leaves the writer's processes (found 4) | 6 left: two `symbiote view`s, two Playwright runs, a `regression/run.mjs` and its shell |
| A new clone waits on trust, unsaid (found 5) | two clones refused every `claude --bg` ("Workspace not trusted") for about 4 h |

What causes them:

- `hive.budget` counts a writer by the last `cost-state` line of its transcript (decision 801),
  and the budget is checked only before a start (the one gate `paced`, decision 796). Claude Code
  writes `cost-state` when a session is stopped, not at a turn's end.
- Hive off stops the sessions (`claude stop`), checks and reviews. A command the writer ran in
  the background outlives its session: it was reparented when its shell ended.
- Hive learns of an untrusted folder only by starting a writer: it fails, is started again once,
  then stops with why (HV4, decision 773).

**Goal**: a writer whose first turn passes `hive.budget` is stopped, with why, before its session
ever stops. Hive off and a stop leave no process a writer started in its worktree, and none of
the person's is touched. Hive on, and each start, say which folder Claude Code does not trust,
before any writer starts. Normal mode is unchanged; Hive without a budget, with every folder
trusted and nothing left running, behaves as today.

## Spend from the transcript (`hive-pacing.ts`)

- **What a writer spent**: for each transcript its thread names, Claude Code's own `cost-state`
  when it is the transcript's newest count (no assistant usage after it). Otherwise the
  transcript at list prices: each assistant message's `usage` once (by `message.id`), its
  subagents' transcripts (`<session>/subagents/*.jsonl`) with it, and never less than an older
  `cost-state` (the spend never goes back).
- **List prices** in a table in `hive-pacing.ts` ($ per million tokens, the claude-api skill's
  table of 2026-11-03): input, output, cache read; cache writes 1.25× input for 5 min, 2× for 1 h.
  A model not in the table is priced as the dearest one in it: the budget stops early rather than
  late.
- **Read from where the last read stopped**, as `transcriptPoints` (V91) reads: whole lines from
  the last offset, a line still being written left for the next read; a file shorter than read is
  read again whole.
- **Checked while the writer works**: at each look at a writing workspace (every 2 s), not only
  at the gate. Over the budget, Hive stops the writer (`stopAgent`), stops what it started (next
  part), and moves the workspace to `stuck` with why: "its spend passed its budget during its
  turn: $41.20 of $40.00 (the writer $41.20, no review)". To go on: raise the budget in Settings,
  then send it a message, as today (decision 801).
- Settings, the Review tab and the card say the spend as they do now (`spent.writer`), so a
  workspace's spend shows from its first minute.

## Hive off stops what the writer started

- **Which processes**: on Linux, every process whose working folder (`/proc/<pid>/cwd`) is the
  workspace's worktree or inside it **and** whose environment (`/proc/<pid>/environ`) has
  `CLAUDE_CODE_SESSION_ID` set to one of the writer's sessions, as the workspace's thread names
  them. Claude Code sets that variable in every command it runs (measured in this session:
  `CLAUDE_CODE_SESSION_ID`, `CLAUDECODE=1`, `CLAUDE_PID`), and a child inherits it.
- **How a writer's process is told from the person's**: by its session id. A shell the person
  opened in the worktree, their editor, their own `symbiote view` and their own Claude Code
  session have no such id, or a different one. The view's own checks and reviews run from the
  view, which has none of the writer's. Never stopped: Symbiote's own process and its parents,
  pid 1, a process of another user (its `/proc` is not readable), and any process outside the
  worktree, even one with the writer's id.
- **When**: at Hive off, after the sessions stopped; at each stop Hive makes (`stuck`, for any
  reason, the budget's included). SIGTERM to each process, SIGKILL to those alive after 3 s, then
  one look again for children started meanwhile. The record's event says what was stopped
  (`processes-stopped`, each pid and its command line cut at 200 characters).
- Not on Linux (no `/proc`): nothing is stopped, and the log says so once.

## Trust said before a start

- **Read without writing**: Claude Code keeps trust in `~/.claude.json`
  (`$CLAUDE_CONFIG_DIR/.claude.json` when set), `projects[<folder>].hasTrustDialogAccepted`.
  Symbiote only reads the file (kept by size and time). Trust is keyed by the repository's main
  checkout: no worktree path is in the file (43 entries read), and HV4's worktrees started there.
  A trusted parent folder does not count (HV7, found 5).
- **Said**: `GET /api/hive/state` and `POST /api/hive` answer `untrusted: <folder>`; Settings'
  Hive page and the dialog for turning Hive on say "Claude Code does not trust <folder>: Hive's
  writers wait until it does. Run `claude` there once and accept". Start in Hive says it too.
- **Each start waits**: the one gate holds a writer's start (its first start, a message, a
  restart) while its folder is untrusted, as a pause with the reason `trust` and the folder,
  recorded and on the card ("Paused: Claude Code does not trust /tmp/hv12/loc"). The runner reads
  trust again at each look: trusted, the writer starts with no click. Running reviews are not
  held (`claude -p` needs no trust).
- **Unknown is not untrusted**: no file, a file not JSON (Claude Code rewrites it while it runs)
  or no `projects` holds nothing, and HV4's handling stays behind it. The e2e suite's fake Claude
  Code has no such file.

## Verification

1. **Unit tests, red first** (`packages/cli/test`):
   - Spend: a transcript with no `cost-state` priced at list prices, one usage per message id,
     subagents counted; a `cost-state` newest wins; an older one is a floor; an unknown model at
     the dearest price; read on from an offset, a cut last line left for the next read; the
     4 HV7 transcripts' numbers as fixtures (cut to their usage lines).
   - The runner: a writer whose first turn passes the budget with no `cost-state` is stopped
     (`stopAgent` called), its step `stuck` with the note and `stop: 'budget'`.
   - Processes: a fake `/proc` folder: the writer's process in the worktree stopped; the
     person's in the worktree (no id, another id) not; the writer's outside the worktree not;
     our own pid and parents not; SIGKILL after the wait. Then a real child process spawned in a
     temporary folder with the variable, stopped, and one without it left running.
   - Trust: trusted, untrusted, a worktree under a trusted checkout, no file, a cut file; the
     gate holds a writer's start with `reason: 'trust'` and lets it go once trusted; a review
     is not held; `/api/hive/state` and `POST /api/hive` say the folder.
2. **e2e**: the Hive page's trust note and the card's trust pause (`hive-pacing.spec.ts`).
3. **Real run** (asked of the person before Hive is turned on): a scratch repository trusted
   once by the person, this branch's build in its own `symbiote view` and `SYMBIOTE_CACHE_DIR`:
   - a budget of $0.50 and a small goal: the writer stopped in its first turn, with why;
   - a writer told to leave a `sleep` and a server running in the background: Hive off stops
     both, and a `sleep` the person started in the worktree keeps running;
   - an untrusted second clone: Hive on and the start say it, the writer waits, then starts once
     the person trusts it (or, without that, the note shown and no writer started).
4. `pnpm check`, `pnpm build`, `pnpm test:e2e`.

**Risks**

| Risk | Mitigation |
|---|---|
| Stopping a process that is not the writer's | both the worktree and the writer's session id; never ours, our parents, pid 1, another user's; the person's processes tested |
| A writer's process clears its environment (`env -i`) | not stopped; recorded as a limit. Its session's commands keep the variable by default |
| Prices change, or a new model | the table's date in the code; an unknown model priced as the dearest; `cost-state` wins once written |
| Transcript at list prices below Claude Code's count | 0.0 % on the 4 HV7 writers; 0.4–3.6 % below on 8 sessions with subagents (see the journal): the budget stops at most that late, and `cost-state` corrects it at the next stop |
| Claude Code moves trust elsewhere | unknown holds nothing: HV4's restart-once-then-stop stays behind it |
| HV13a beside it changes Settings' Hive page and `hive.*` docs | small, separate rows; merged in order |

**Order**: spend (it changes what the gate reads), then the processes, then trust; the real run
last.

**Decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1093 | What does a writer spend before Claude Code's count? (replaces 801's writer count) | **Claude Code's `cost-state` when it is the transcript's newest; otherwise the transcript at list prices, each message's usage once, with its subagents, never below an older `cost-state`; an unknown model at the dearest price** | `cost-state` comes only at a stop (36–94 min, $8.76–$26.04 by then); list prices matched it to the cent on HV7's 4 writers |
| 1094 | When is the budget checked? (extends 801) | **Before each start, as now, and at each look while the writer works; past it, Hive stops the writer and the workspace, with why** | A first turn alone cost $24–26; a check only at starts never sees it |
| 1095 | Which processes are the writer's? | **Those whose working folder is in the workspace's worktree and whose environment has `CLAUDE_CODE_SESSION_ID` set to one of the writer's sessions; never ours, our parents, pid 1 or another user's** | Claude Code sets the variable in every command; the person's shells and sessions lack it or have another; a folder alone would stop the person's |
| 1096 | When are they stopped? | **At Hive off and at each stop Hive makes: SIGTERM, SIGKILL after 3 s, one look again; recorded** | Decision 690: Hive off stops everything; HV7 left 6 processes |
| 1097 | How is Claude Code's trust read? | **`projects[<main checkout>].hasTrustDialogAccepted` in `~/.claude.json` (or `$CLAUDE_CONFIG_DIR`), read only; a file missing or unreadable is unknown and holds nothing** | Writes nothing of the person's; trust is keyed by the main checkout; a parent does not count |
| 1098 | What does Hive do with an untrusted folder? (before 773's restart) | **Hive on and Start in Hive say it; the gate holds each writer's start as a `trust` pause, read again at each look, going on by itself once trusted** | Two clones waited 4 h unseen; a held start costs nothing and the person sees why |

**Not in HV7a**: HV7's other parts (a failed check run again, checks at once, no second check at
landing), which stay in HV7, proposed. HV13. A landed workspace cleaned up (HV4's later list).
Codex writers (Hive drives Claude Code only).

## As built (HV7a)

- **The spend's record is written when it moved $0.05** while the writer works: a look every 2 s
  would rewrite the record at each look. The budget is compared with the spend read, not the one
  written.
- **A model the table does not know** is priced at the table's dearest output price (Fable 5.1's
  $10 / $50).
- **e2e servers get a Claude Code config folder of their own** (`CLAUDE_CONFIG_DIR`, empty).
  `serveCommits` had none, so its views read the person's `~/.claude.json`, found their scratch
  repositories untrusted and held three specs' writers.
- **The trust notes are `role="note"`**: a page's `status` is its save message (two specs looked
  it up by that role).
- **Where the trust is said**: the answer to Hive on, `/api/hive/state`, the question's "Before it
  starts" (a warning: Hive still turns on), Settings' Hive mode page, Start's brief, and each held
  workspace's card ("Paused: Claude Code does not trust …").
- **Decision 1099 not used.**

**Results.**

- Unit: 20 new tests (the spend, 5; the processes, 5 with a real `sleep` stopped and one left; the
  trust, 3; the runner, 6; the server, 1), red first for the right reasons; the viewer's 2 unit
  tests and its e2e test were written with their code. `pnpm check`: 3,936
  tests pass. e2e: 498 viewer and 32 nexus tests pass (a first run failed 3 issue specs on the
  person's own trust record; fixed above).
- **Real run** (2026-11-15, this branch's build, its own view and `SYMBIOTE_CACHE_DIR`, Opus at
  `high`, scratch repositories `/tmp/hv10a-reach/loc`, trusted, and `/tmp/hv7a-untrusted/loc`,
  new):
  - **Budget**: `hive.budget` $0.50, a large goal. The record said $0.39 at 13 s; the next
    message (about 3 min of output) took it to $0.89, and Hive stopped the writer 3.5 min into
    its first turn: "its spend passed its budget during its turn: $0.89 of $0.50 (the writer
    $0.89, no review). Hive stopped its agent". The transcript had no `cost-state` before; the
    one Claude Code wrote at the stop said $0.8872064, the transcript at list prices $0.887206.
  - **Hive off**: a writer told to leave `nohup sleep 3000 &` and `nohup python3 -m http.server
    8765 &` in its worktree; each carried its session id (`a3dac09a…`). Beside them, a `sleep
    3001` with no session id and a `sleep 3002` with another session's (the person's stand-ins).
    Hive off at 10:39:29.8 stopped the session at :30.7 and `sleep 3000`, its shell and the
    server at :30.8 (`processes-stopped`); 3001 and 3002 kept running.
  - **Trust**: in the new clone, `/api/hive/state` and Hive on said `untrusted:
    /tmp/hv7a-untrusted/loc`; the start was held (`paused`, `trust`), no session. The person ran
    `claude` there and accepted; at the next look Hive said `goes-on` and started the writer, not
    as a restart.
  - Each stop's `cost-state` against the transcript at list prices: $0.89 / $0.89, $0.50 /
    $0.50, $0.42 / $0.42. The run cost $1.81.
