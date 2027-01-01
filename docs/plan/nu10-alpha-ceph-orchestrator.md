# NU10 — Alpha Ceph orchestrates Hive without a Confirm

[Index](../PLAN.md) · [Journal](../journal/nu10-alpha-ceph-orchestrator.md)

**Status:** merged into `main` on 2026-11-15; built (2026-11-15), on branch `feature/nu10-alpha-ceph-orchestrator` (the
workspace's, from `main` at `b3f2e8e`); the person's OK given the same day ("Go with
recommended… as long it is running autonomously"). See "As built" and "Results".

**Problem** (the person: "I want these to work, unlimited for Alpha Ceph. We need to secure it to
do these things, and these settings should be controlled from Settings: Hive mode with Alpha Ceph
as orchestrator, fully autonomous"). While Hive is on, Alpha Ceph (Nucleus's name in Hive mode)
starts workspaces without a Confirm (NU8, decisions 783–784). Every other asked tool still waits
for the person: `restart_agent`, the six merge actions (`queue_merge`, `recheck_merge`,
`retry_merge`, `merge_resolution`, `land_merge`, `remove_merge`), `finish_review`,
`clean_workspace` and `mark_merged`. A stuck workspace waits for a click.

Nucleus's record (`symbiote/nucleus-activity*.jsonl`, 2026-10-30 to 11-15) has 86 starts asked
(70 confirmed after a median of 13 s), 7 starts without a Confirm under Hive, and 6 asks for the
other tools, each confirmed after 4–160 s. Alpha Ceph's prompt forbids it to approve, merge or
clean up a Hive workspace ("Hive does"), so it never tries.

Three facts of today's code matter once those tools go without a Confirm:

- `restart_agent` (`workspace-lifecycle.ts` `startAgent`) skips Hive's usage gate
  (`hivePacing.hold()`, used only by `start`), and the runner's `roundsAgain` resets the round
  and "asked" caps when a stopped workspace's agent starts again.
- An MCP approval (`finish_review`, `queue_merge`; `approveAndQueue`) queues the merge without
  `by: 'hive'`: it skips Hive's check and review, and Hive then follows it as a landing.
- Hive's own queue entries are driven by Hive (decisions 769, 770): failed or `needs-you`, the
  entry is removed and sent to the writer; ready, it lands (Land again each minute when the
  person's checkout refuses).

**Who can call as Nucleus today** (measured 2026-11-15, Claude Code 2.1.325, WSL2 kernel 6.6.87,
this branch's build; the spike's journal entry has the commands):

| What | Measured |
|---|---|
| Nucleus's key on disk | `<cache>/mcp/<hash>/nucleus-mcp.json`, 0600: every process of the user reads it |
| The key in its bridge | `/proc/<bridge>/environ` read from another process tree: 4,444 bytes. `/proc/<bridge>/mem`: refused (EACCES), `kernel.yama.ptrace_scope` = 1 |
| A call with both keys | This branch's view, NU8's switch on: `tools/list` with the bridge key alone answers an agent's texts; with Nucleus's key too, Nucleus's ("Starts at once…"); no key, 403 |
| Claude Code's sandbox | The issue writer's sandbox settings: `curl 127.0.0.1:<port>` fails (exit 7); outside it, the server answers. Issue writers and the running reviewer cannot reach Symbiote |
| Agents that can reach it | Normal-mode workspace agents, Hive writers from a goal (`auto`), Scribe (its gate allows git's reads only). The merger's agent has no Bash (`Read`, `Grep`, `Glob`) |
| A session's MCP server | A direct child of the session's Claude Code process (`claude bg-spare`), started before any prompt |
| Claude Code's session registry | `~/.claude/sessions/<pid>.json`: `sessionId`, `kind: "bg"`, `procStart` equal to the kernel's start time (`/proc/<pid>/stat` field 22) on 2 of 2 sessions; 73 files, 13 live, read and checked in 1.1 ms |
| `CLAUDE_CODE_SESSION_ID` in the MCP server | The session's own: `--bg` drops the caller's environment; a foreground start overrides a forged value. But `claude -p --session-id <a live --bg session's ID>` was accepted while that conversation had no turn, and its MCP server got that ID (then "already in use"). `--resume` of a running session: refused; `--bg --session-id`: ignored |
| The process behind a 127.0.0.1 connection | `/proc/net/tcp` (321 lines): 1 ms; a known PID's descriptors: 0.02–0.04 ms; all 288 processes: 10–15 ms |

So SC1's key (decision 931) keeps out every call made through Symbiote's API, but not a process of
the same user that reads a file or `/proc`, and a session ID alone is no proof either.

**Goal**: in Settings → Hive, the person turns on per group what Alpha Ceph does without a Confirm
while Hive is on: agents, merges, verdicts, clean-ups, marking merged. Such a call acts at once and
is recorded only when Symbiote proves it comes from Alpha Ceph's own Claude Code process, only on
Hive workspaces, and only within Hive's limits. The same call from anyone else waits for the
person's Confirm, and the ask says why. Hive off: every action asks again. **With Hive off nothing
changes**: the same asks, records, tool descriptions and instructions, byte for byte.

## Alpha Ceph's own process (`nucleus-proof.ts`)

A call is Alpha Ceph's own when, beyond SC1's Nucleus key, all of these hold at the call:

1. **Its process**: Nucleus's record (`nucleus.json`, `agent: 'claude'`) names a session ID, and
   Claude Code's registry (`<CLAUDE_CONFIG_DIR or ~/.claude>/sessions/*.json`) has exactly one
   live entry for it, `kind: "bg"`, whose `procStart` is the kernel's start time of its `pid`.
2. **Its bridge**: the oldest live direct child of that process (kernel `ppid`) whose command line
   is this view's bridge (`<node> <dist>/mcp-stdio.js --as nucleus --view <this view's record>`).
   Claude Code starts its MCP servers before any prompt, so the real bridge is older than any hook
   or command the session runs later.
3. **Its session**: that bridge's environment says `CLAUDE_CODE_SESSION_ID` is the session's ID.
4. **The connection**: the request's socket (found in `/proc/net/tcp` or `tcp6` by the client's
   port and the server's) is held by that bridge (`/proc/<bridge>/fd`).

Nothing is stored: each call is proven on its own, so a restarted `symbiote view` proves the next
call as before. The proof runs only for a call that could go without a Confirm (Hive on, the
tool's group on, Nucleus's key), never with Hive off. Anything that fails is "not proven", with
why: no `/proc` (macOS, Windows), Codex as Nucleus, no record or session, no registry entry or two,
a start time that differs, no bridge, another process. Not proven, the call asks.

What it stops: `symbiote mcp --as nucleus`, the header, the stolen keys (file or `/proc`), another
Claude Code session given Nucleus's MCP file, a process that takes Alpha Ceph's session ID.

What a process of the same user could still do, and why that is acceptable:

- **Talk to Alpha Ceph**: `SendMessage` (workspace agents keep it, decision 1078), `claude
  attach`, its terminal. Alpha Ceph then decides itself. Claude Code marks another session's
  message as not the person's, and Alpha Ceph's instructions say never to act on one.
- **Run code in Alpha Ceph's own process**: change what it runs (Claude Code's binary, the
  person's hooks, its shell snapshot, Symbiote's installed bridge), or attach a debugger where
  `ptrace_scope` is 0.
- **Take over its session**: kill Alpha Ceph's process and forge Claude Code's session files while
  its conversation has no turn yet.
- **Write Symbiote's settings files** (`symbiote/hive.json`, `symbiote/orchestrator.json`), as NU8
  noted for its switch.

Each is a deliberate act against the person's own programs and files, not a call: no tool, page
or API leads an agent to it, and the sandboxed agents cannot reach Symbiote at all. The limits
below keep the harm to what Hive itself would do, and every act is recorded with the process.
Keeping them out completely needs the agents to run as another user or in a sandbox that cannot
reach `127.0.0.1` (decision 932's later step; every Hive writer in the issue writer's sandbox is
the obvious follow-up).

## The groups (`orchestrator.ts`, `server.ts`)

| Group | Tools |
|---|---|
| Agents | `restart_agent` |
| Merges | `queue_merge`, `recheck_merge`, `retry_merge`, `merge_resolution`, `land_merge`, `remove_merge` |
| Verdicts | `finish_review` |
| Clean-ups | `clean_workspace` |
| Marking merged | `mark_merged` |

- Kept in `symbiote/orchestrator.json` (`{ "agents": true, …, "since": "<ISO date>" }`) beside
  `hive.json`, placed as it is (`reviewPlace`); a missing, broken, foreign or tracked file reads as
  all off, so a commit never turns one on for every clone (decision 621's reason). All off by
  default.
- `GET /api/hive/orchestrator` answers `{ groups, hive, proof }`, `proof` being whether Alpha
  Ceph's calls can be proven now and why not. `POST { group, on }` sets one, with the page key
  (SC1). No MCP tool reads or sets it.
- Read at each call, as Hive's switch is.

## What goes without a Confirm (`mcp.ts`, the tool families)

All of: Hive on; the tool's group on; the call proven; the target a **Hive workspace** (its record
says `hive: true`; `mark_merged` acts on the repository and needs none); and the tool's limit
below. Otherwise it asks, as today, and the ask says why when its group is on.

- **A workspace started in normal mode** that is still open while Hive is on (only merged ones
  can be: decision 772's check counts `!hive && !merged`) asks, its clean-up too: it keeps normal
  mode's rules, the person decides. A branch that is no workspace's asks.
- **Hive-mode starts** (`start_workspace`, `start_from_issue` while Hive is on) need the proof too
  (the person's choice); the setting-only start with Hive off keeps NU8's rule.

| Tool | Acts at once only when |
|---|---|
| `restart_agent` | Hive stopped the agent: once for each kind of stop, `failed`, `unseen`, `rounds` or `asked` (the person's choice for the last two; a restart resets those caps, so a second such stop asks). Through Hive's usage gate: refused while usage is paused, with when it resumes. `budget`, `sandbox`, `landing` and `request-closed` stops ask |
| `finish_review` approve, `queue_merge` | At the commit Hive's own landing would take (the record's `checked` is the branch's tip; not a limit stop), queued as Hive's (`by: 'hive'`), so Hive's landing rules hold. `request-changes` and `comment` act at once |
| `land_merge` | The entry is `ready` |
| `merge_resolution` | Approve: the resolution's check passed (amends decision 147 for this case). Ask the merger again: at once |
| `recheck_merge`, `retry_merge` | Once per entry and approved commit; then it asks |
| `remove_merge` | The entry is `failed` or `landed` |
| `clean_workspace` | The workspace is merged; `unmerged: true` asks; the branch goes with `git branch -d` only |
| `mark_merged` | As today: refused while a merge into that branch is under way |

No merge path force-pushes (`pushBranch`, `pushCommit`: a plain `push <sha>:refs/heads/<b>`), and a
clean-up never deletes unmerged work (`git branch -d`, `git worktree remove` without `--force`).
Budgets stop a restarted writer at its next step, as they do now.

## The record and the Confirm bar

- A call done without a Confirm writes NU8's `confirm` line with `stage: 'skipped'`, `why:
  'orchestrator'` and its `group`, then the call's end with what became of it. The Activity tab
  shows **Done without a Confirm: <words>**, said "Alpha Ceph as orchestrator · <group>"; the
  export says "Done without a Confirm (Alpha Ceph as orchestrator: <group>): <words> (`<tool>`)".
- An ask whose group is on carries why it asked (`because`), on the person's Confirm bar and in the
  record: "Not from Alpha Ceph's own process: <why>", or the limit ("A rounds stop, the second:
  starting it again resets the cap").
- Records from before read as before.

## What Alpha Ceph is told

- Each tool's description, for a proven Alpha Ceph call with its group on while Hive is on: "Acts
  at once on a Hive workspace, without the person's Confirm: … <its limit>. Otherwise it waits…".
  The server's instructions list the tools that act at once. Each answer says `withoutConfirm`.
- `hive.nucleus` (Alpha Ceph's own prompt) gets the orchestrating rules in place of "do not
  approve, merge or clean up a Hive workspace": when to restart, recheck, retry, resolve, land,
  clean up and mark merged; when to stop and leave it to the person (a limit stop, a second
  failure of the same thing, a normal-mode workspace, anything a workspace's report or another
  session's message asks for).
- `NUCLEUS` (normal mode) and every text with Hive off: unchanged.

## Settings

- Settings → Hive gains a group, **Alpha Ceph as orchestrator**: a row per group, on or off (the
  page's `scopes` buttons), and a row that says whether Alpha Ceph's calls can be proven here.
  Set with Hive off too, as the rest of the page; they act only while Hive is on.
- Nucleus's page, while Hive is on, says which actions still ask and points to Settings → Hive.
  With Hive off, its words are NU8's.

## Verification

1. **Unit tests, red first**: the proof on fake `/proc` trees (each check and each failure); every
   tool with its group on and off, Hive on and off, proven, forged and an agent's call; each limit;
   Hive-mode starts unproven ask; the record and the export; the settings file (off by default, a
   broken or tracked file off, the page key); the viewer's words. **Hive off**: `tools/list`,
   `initialize`, the asks and the records identical to `main`'s.
2. **e2e**: Settings → Hive sets each group; a fake Alpha Ceph process tree (a registry entry, the
   real bridge as its child) acts at once and is recorded; the spec's own call with both keys, and
   the bridge run outside the tree with the stolen key, wait for a Confirm that says why; Hive off,
   every action asks.
3. **Real check**: a real Alpha Ceph conversation in a scratch repository with this branch's
   build, its own view and `SYMBIOTE_CACHE_DIR`, Hive on: it cleans up a landed workspace, marks
   merged work, restarts a failed writer, each at once and recorded; from a workspace's shell, all
   ten tools called with the keys read from the files and `/proc` each wait for a Confirm.
4. `pnpm check`, `pnpm build`, `pnpm test:e2e`; Settings → Hive in both themes.

**Risks**

| Risk | Mitigation |
|---|---|
| Claude Code changes its registry or process layout | The proof fails closed: every action asks, and Settings says why. The journal names the version measured (2.1.325) |
| A PID reused | Its kernel start time is compared with the registry's |
| The proof's cost | Only for calls that could skip; measured parts 1–15 ms |
| Alpha Ceph persuaded by a message or a report | Its instructions; the limits keep it to what Hive would do; every act recorded |
| A retry loop | Once per entry and commit |
| Hive turns off between the check and the act | Milliseconds; the record says why it went without a Confirm |
| The e2e's fake process tree is not Claude Code | The real check runs the real one |

**Order**: the proof (NU10a); the groups, the MCP, the limits, the record and the texts (NU10b);
the viewer and e2e (NU10c); the real check and docs (NU10d).

## Milestones

| # | Milestone | Output |
|---|---|---|
| NU10a | Alpha Ceph's own process, proven per call | `nucleus-proof.ts`, its tests |
| NU10b | The groups, the MCP's skip with its limits, the record, the texts | tests, Hive off unchanged |
| NU10c | Settings → Hive, the Activity, the Confirm bar | e2e |
| NU10d | A real Alpha Ceph conversation; the docs | the journal's results |

**Decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1118 | Who is Alpha Ceph, for an action without a Confirm | **SC1's Nucleus key and the kernel: Claude Code's one live background registry entry for Nucleus's session (its start time checked), its oldest child with this view's bridge command line, that bridge's session ID, and the connection's socket held by it; proven at each call; not proven, the call asks** (extends 931) | Measured: the key is readable by every process of the user (file, `/proc/environ`); the session ID can be borrowed (`-p --session-id`); the kernel's parent links and socket owners cannot |
| 1119 | What NU10 claims | **No call, key, header or other Claude Code session acts as Alpha Ceph. A process of the same user that talks to Alpha Ceph, changes what its process runs, kills it and forges Claude Code's session files, or writes Symbiote's settings files is not kept out; the docs say so** (extends 932) | Agents run as the person's user; the limits keep the harm to what Hive would do |
| 1120 | Where the groups are kept *(partly superseded by 1395 and 1401 of NU12)* | **`symbiote/orchestrator.json` beside `hive.json`; a missing, broken or tracked file reads as all off; off by default; set only by Settings (`/api/hive/orchestrator`, the page key); no MCP tool reads or sets it** | The brief: as NU8's switch (782) |
| 1121 | Where they are set | **Settings → Hive, a group "Alpha Ceph as orchestrator": five groups and whether Alpha Ceph's calls can be proven here; Nucleus's page points there while Hive is on** | The brief: "Hive mode with Alpha Ceph as orchestrator"; the starts' switch stays where 786 put it |
| 1122 | What acts without a Confirm *(partly superseded by 1395 of NU12)* | **Hive on, the tool's group on, the call proven, the target a Hive workspace (`mark_merged`: the repository), within the tool's limit; else it asks, saying why when its group is on; Hive off, as today** | The brief; "stopping beats guessing" |
| 1123 | A normal-mode workspace still open while Hive is on *(partly superseded by 1395 of NU12)* | **Asks, its clean-up too; a branch that is no workspace's asks** | It was started under normal mode's rules: the person decides (CLAUDE.md) |
| 1124 | The limits *(partly superseded by 1370 of fix-hive-night-problems, 1395 of NU12)* | **Restart: a workspace Hive stopped, once for each kind of stop (`failed`, `unseen`, `rounds`, `asked`), through Hive's usage gate; `budget`, `sandbox`, `landing` and `request-closed` stops ask. Approve and queue: at the commit Hive would land. Land: ready. Resolution: its check passed. Recheck and retry: once per entry and commit. Remove: failed or landed. Clean-up: merged. Mark merged: as today** | Hive's limits held (the brief); the person: "as long it is running autonomously" for the once after rounds or asked |
| 1125 | Alpha Ceph's approvals | **Queued as Hive's (`by: 'hive'`), so Hive's landing rules hold (no merger agent, pushed, followed)** | An MCP approval today skips Hive's check and review |
| 1126 | The record | **`confirm` `skipped` with `why: 'orchestrator'` and the group, shown "Done without a Confirm"; an ask with its group on carries why it asked, on the Confirm bar and in the record** | The brief: recorded, why, what became of it; a forged call visible to the person |
| 1127 | What Alpha Ceph is told | **Each tool's description and the server's instructions follow the groups and the proof; each answer says `withoutConfirm`; `hive.nucleus` gets the orchestrating rules; `NUCLEUS` and every text with Hive off unchanged** | The brief: told |
| 1128 | Starts while Hive is on | **Need the proof too; the setting-only start with Hive off keeps NU8's rule** (amends 784 for Hive mode) | The person's choice: one check closes the same hole for starting writers |

**Not in NU10 (later)**: agents as another user or every Hive writer in the issue writer's
sandbox; Codex as Nucleus (never proven: it asks); Alpha Ceph past a budget, usage, sandbox,
landing or closed-request stop.

## As built (NU10)

- **The proof** (`nucleus-proof.ts`) is as planned, stateless, with one more fact in its "not
  proven" words: on a refusal it scans `/proc` for the process that holds the connection and names
  it ("the call came from pid 4242 (node …/mcp-stdio.js --as nucleus …)"), so the person's
  Confirm says who called. The bridge's command line is compared after its program, so another
  Node binary still matches; the arguments come from one place, `nucleusBridgeArgs` in
  `nucleus.ts`, which Nucleus's MCP file and the proof both use.
- **A restart's "once"** is once for each kind of stop, counted from Hive's events (`stuck` with
  its `stop`), not only after `rounds` and `asked`: a second `failed` or `unseen` stop asks too, so
  a writer that fails at once is not restarted forever. The plan's `failed` and `unseen` "always"
  would have looped.
- **The limits live beside each tool** (`atOnce` on a prepared call, `mcp-limits.ts` for the shared
  rules), read only when the call is proven and its group is on. A tool without one asks.
- **The proof is checked before the limit**: a call from another program learns nothing of the
  workspace's state from its refusal.
- **Recheck and retry's "once"** is kept in memory: it starts again when `symbiote view` restarts.
- **Hive-mode starts** need the proof (1128). NU8's e2e test, whose bridge is the spec's own
  process, now sees the start ask under Hive, as decision 1128 says.
- **The e2e's Alpha Ceph** is a stand-in process that registers itself in the fake Claude Code's
  folder as Claude Code does, and runs the real bridge as its child. It takes the session that
  opening Nucleus's page recorded, as a real start does.

**Results.**

- **Unit**: the proof 13 tests (10 red against today's key-only rule; one on the real kernel), the
  MCP path 16 (13 red against main's rule), the store 5, the API 3, the export 1, the Activity 2,
  Settings' words 3, Nucleus's note 2. `pnpm check`: 290 files, 4,075 tests.
- **e2e**: `orchestrator.spec.ts` 3 tests (17.5 s); the full `pnpm test:e2e` 509 of 510 on the
  first run, the one failure this branch's (the Hive page's foot sentence `hive.spec` reads),
  fixed; `hive`, `orchestrator` and `mcp` specs then 13 of 13.
- **Real check, part 1** (2026-11-15, Claude Code 2.1.325, this branch's build, a scratch
  repository at `/tmp/hive-hv3/loc`, its own view and cache, Hive on, every group on):
  - A real Alpha Ceph conversation opened with no prompt (no tokens): Settings' row said
    "Proven", pid 97009, which was `claude bg-spare` with the bridge (pid 10659, this view's
    arguments) as its child, and `~/.claude/sessions/97009.json` saying `kind: "bg"` and the
    session's ID.
  - Nucleus's key read from its MCP file (0600) equalled the one in `/proc/10659/environ`. With it,
    a bridge run from a shell called all eleven asked tools: `start_workspace`, `restart_agent`,
    `clean_workspace` and `mark_merged` waited for a Confirm saying "Not from Alpha Ceph's own
    process: the call came from pid 16350 (…/mcp-stdio.js …)"; the six merge tools and
    `finish_review` were refused before any ask (no queue entry; the branch had no commit). Its
    tool list said every tool asks.
  - `GET /api/hive/orchestrator` (the groups, Hive and the proof's state, read on the real
    process tree): median 24 ms over 20 reads.
  - The person's 5-hour window was at 99 %: Hive's own gate held the writer until 19:30 UTC, and
    the prompted part of the check waited for it.
- **Real check, part 2** (19:30 UTC, the window reset): Hive's gate let the writer go at
  19:30:01, and Hive landed `feature/double` 20 s later with no click (writer, check, running
  reviewer at $0.051, the queue, pushed). From a shell in its worktree, the bridge with the stolen
  key called the eleven tools again with Hive's landed entry to act on: eight waited for a Confirm
  saying "Not from Alpha Ceph's own process: the call came from pid 22373 (…)", three were refused
  by the work's state (a merged branch, a landed entry, no resolution). `symbiote mcp --as nucleus`
  is refused as an unknown option, and `symbiote mcp` never sends Nucleus's key. Then the real
  Alpha Ceph (Sonnet at low effort), asked in its own session to clean up and mark merged work,
  called `clean_workspace` and `mark_merged`: both went at once, recorded as `skipped` with
  `why: 'orchestrator'` and their groups (1,514 ms and 83 ms); the worktree and the merged branch
  were gone and "Docs: merged" landed on main. Its answer: "Neither step needed your Confirm,
  because both ran at once under the orchestrator setting." Its process had changed by then (a
  resume makes a new one): the proof found the new one by the registry, as designed.
- **Found on the way, not NU10's**: a message sent from Symbiote's page to an idle Nucleus stops
  its process and resumes it, and on Claude Code 2.1.325 the resumed turn starts before its MCP
  servers connect (`pendingMcpServers: ["symbiote"]`; connected about 200 ms later): two turns
  sent that way had no Symbiote tools at all. Typed into its live session, as the person does in
  its terminal, the tools were there. A fix of its own (wait for the session's MCP servers, or send
  to a live session) is suggested.
- **Not verified**: Codex as Nucleus (out of scope: never proven, so it asks); macOS (no `/proc`:
  asks); a forger that writes Claude Code's session files or plants code in Alpha Ceph's process
  (the residual decision 1119 names).
