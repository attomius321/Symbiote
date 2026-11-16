# Journal: V111 — Thread and Activity as one tab

[Index](../JOURNAL.md) · [Plan](../plan/v111-thread-one-tab.md)

## V111 spike — the threads' senders and task ends, and a prototype on real records (2026-11-16, branch `feature/thread-activity-one-tab`)

Measured the 208 threads and 154 activity records in the main checkout's `symbiote/` (read only):
who sent each prompt and whether it carries Markdown, every `<task-notification>` (shape, length,
entities, its call), and the tabs' first rows and scroll on the largest record. Then built the
combined tab as a prototype in a copy of `packages/viewer` (outside the repository, served with
`SYMBIOTE_VIEWER_DIR`) and shot it on copies of four workspaces' records and Nucleus's, both
themes at 2560×1440 and 1440×900 ([the plan's page](https://claude.ai/artifact/VfYGB4P4MqPGgnfX9YMieR)).

**Learned**:
- **Markdown is everywhere but the reports are the only ones drawn**: 204 of 208 briefs, 132 of
  466 later prompts and 10 of 90 questions carry it; 641 of 764 reports, which are drawn.
- **A task's end has five shapes, and the summary is often the command itself**: 646 commands
  ended, 51 failed, 127 monitor events, 45 monitor ends, 5 subagents; Nucleus's record adds MCP
  tasks. 162 (19 %) carry HTML entities; 173 are over 120 characters (p90 306, longest 7,719).
  When the agent gave its Bash call a description, Claude Code quotes that instead ("Run pnpm check
  and build"); 745 name their call, 580 of those calls are recorded, 275 with `about`.
- **Most work runs through Bash**: 312 of 349 calls on `refactor/cli-services`, 387 of 397 on
  `fix/ci-green`, no `Read` at all on either. A fold that says "Explored 12 files" would have to
  guess at commands' arguments; it says "explored 160×" there and counts files only where `Read`
  names them.
- **Folding makes the tab lighter than Activity**: on `feature/redesign-finish` the prototype drew
  29 rows and 1,354 DOM nodes (Activity 159 and 4,016; Thread 27 and 891), first rows at 203 ms
  (Activity 217, Thread 168), scroll at 60 fps; its largest fold (37 phases) opened in 28 ms. On
  Nucleus's 131 messages, drawing every one as Markdown raised long tasks from 69 to 169 ms: rows
  must be memoised and each text lexed once.
- **A task's end with no work beside it** (Nucleus's MCP tasks between two messages) fell into a
  phase's row with an empty title in the first prototype: it needs its own small row.
- **Scratch views with real states**: a fake `claude` answering `agents --json --all` from a JSON
  file gives `plan-ready`, `ready` and `working` without Claude Code; the page key is one-time, so
  a run trades it once and keeps the key.

**Verification**: measurements only; the prototype is not the build. Not verified in the spike:
History, a Hive workspace's tabs, a waiting question, a Codex workspace.
