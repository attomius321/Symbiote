# Journal: HV7a — Hive's guards before unattended starts

[Index](../JOURNAL.md) · [Plan](../plan/hv7a-unattended-guards.md)

## HV7a spike — the transcript at list prices, the writer's mark, Claude Code's trust (2026-11-15, branch `feature/hv7a-unattended-guards`)

Read only: the four writers' transcripts of HV7's runs (`~/.claude/projects/-home-anton-hv6-*`),
eight other sessions of this machine that ran subagents, this session's environment, and the
`projects` of `~/.claude.json`.

**Learned**:
- **List prices give Claude Code's count to the cent**: each assistant message's `usage` once by
  `message.id` (the first line and the last of a message gave the same sum), Opus 5.5 at $4 / $20,
  cache reads $0.20, cache writes 2× input for 1 h: $26.04, $10.99, $17.46, $24.48 against
  `cost-state`'s $26.04, $10.99, $17.46, $24.48.
- **Subagents are in other files**: `<session>/subagents/agent-*.jsonl`. On 8 sessions with
  subagents, the main transcript alone came to 72–99 % of `cost-state`; with its subagents,
  96.4–100 % ($7.53 of $7.81, $41.61 of $42.67, $10.35 of $10.48). The rest is spend no
  transcript records. So the transcript is a floor a few percent under, and `cost-state` wins
  once written.
- **Every command a Claude Code session runs carries its session id**: `CLAUDE_CODE_SESSION_ID`,
  with `CLAUDECODE=1` and `CLAUDE_PID`, in this session's Bash. The thread names each writer's
  sessions (`session` on every entry), so a process is the writer's by its own environment, which
  outlives the session that started it.
- **Trust is a key in `~/.claude.json`**: `projects[<path>].hasTrustDialogAccepted`, 43 entries
  here, none a worktree: the main checkouts (`/home/anton/hv6/single`, `/tmp/hv12-again/loc`) are
  keyed, and their worktrees started. The file is 253 KB and is rewritten by running Claude Code
  processes, so a read can catch it cut.

## HV7a — the budget from the first turn, Hive off stops what writers started, trust said before a start (2026-11-15, branch `feature/hv7a-unattended-guards`)

Built the three parts decision 1033 asks before HV13: a writer's spend from its transcript at list
prices until Claude Code's count, checked at each look while it works (1093, 1094); the
processes a writer left in its worktree stopped at Hive off and at each stop, told from the
person's by `CLAUDE_CODE_SESSION_ID` (1095, 1096); Claude Code's trust read from its config and
said at Hive on and each start, a writer's start held until trusted (1097, 1098).

**Learned**:
- **A message is the budget's step**: the transcript gets a message's line only when the message
  ends. The real run's writer went from $0.39 to $0.89 in one message of about 3 minutes, so the
  stop came $0.39 past a $0.50 budget. With budgets in tens of dollars that is a few percent; a
  budget is a limit within one message's cost.
- **Claude Code wrote no `cost-state` before the stop**: its first two lines came when Hive
  stopped the session, $0.8872064, and the transcript priced at list prices gave $0.887206.
- **The person's own trust record leaked into e2e**: `serveCommits` passed no
  `CLAUDE_CONFIG_DIR`, so 3 of 498 specs read `~/.claude.json` and held their writers. Every e2e
  server now gets an empty config folder.
- **A notice with `role="status"` collides** with a page's save message that specs look up by
  role: notes take `role="note"`.
- **The page key**: a real run's API calls trade the printed `#k=` token at `POST /api/session`
  (`{"k": …}`) for the `x-symbiote-key` header.

**Verification**: 20 CLI tests first, red for the right reason (the viewer's 2 unit tests and 1 e2e test were written with their code), `pnpm check` (3,936 tests),
`pnpm build`, `pnpm test:e2e` (498 viewer, 32 nexus). A real run in two scratch repositories
showed each part (the plan's Results): a writer stopped in its first turn at $0.89 of $0.50; Hive
off stopping a writer's `sleep`, shell and HTTP server while two processes standing for the
person's kept running; an untrusted clone said and held, then started by itself once the person
trusted it. $1.81 in all.

Not verified: macOS (no `/proc`: nothing is stopped there, as the docs say); a writer whose
command clears its environment (`env -i`: not stopped); a subagent's spend in a real run (the
spike measured it on recorded sessions only); a stop for 3 rounds or `unseen` in a real run (unit
tested).

Merged into main (2026-11-15).
