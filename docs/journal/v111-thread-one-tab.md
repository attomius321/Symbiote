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

## V111 — one Thread tab: every message as Markdown, the work folded between (2026-11-16, branch `feature/thread-activity-one-tab`)

The Thread tab now draws Activity's groups as a spine (decisions 1131–1137): every message open
and drawn by `ui/markdown.ts`, whoever sent it; Symbiote's prompt folded to its heading; the plan
typeset and the tab opened at it; the work between two messages one line that opens to its phases;
a background task's end a row in the phase at its time, in its call's words, its command decoded
when opened. The Activity tab is gone (`&activity` opens Thread; History's tabs are Thread, Brief,
Changes); Nucleus's Activity draws the same spine.

**Learned**:
- **The review's verdict was drawn twice**: as a message ("Your review: Changes requested") and,
  once sent, as the person's verdict in Symbiote's words. The e2e test that sends a verdict found
  two senders where one was asked for. The review's verdict now stands as a line that opens to its
  words.
- **Opening at the plan stopped the view following the end**: the reply under it, sent, was out of
  sight (`workspaces.spec.ts`'s "the newest is in view"). The view follows the end again once no
  plan waits.
- **A short read joins the phase next to it** (`stragglers`): a task's end placed "in the phase it
  starts" landed in the test run before two reads, which `runs.ts` had merged. The unit test now
  has the reads form their own phase; the rule holds.
- **`useSyncExternalStore` needs a server snapshot to render in a test**: `NucleusIcon` reads Hive
  mode through `useHive`, which threw under `renderToStaticMarkup`. It is off there now.
- **A file name that differs from another only by case passed the branch's check**: `Spine.tsx`
  beside `spine.ts`. `test/files.test.ts` reads `git ls-files`, and the new file was not tracked
  when `pnpm check` ran; the merger's check on `main` failed on it. Renamed `SpineRows.tsx`. Run
  the check after `git add`.
- **Drawing every message costs on Nucleus**: its 131 messages took long tasks from 59 to 162 ms
  (rows are memoised by their words, each text lexed once); first rows stayed within noise.

**Verification**: tests first, `task-end.test.ts` (9) and `thread-spine.test.ts` (13) red on stubs
for the right reason; `pnpm check` 4,099 tests; `pnpm build`; e2e: the viewer suite 511 of 513 in
one run under other workspaces' load (load average about 12); the two others passed when run
alone: `issues-start.spec.ts:216` (an issue's Start, no part of this tab) and
`orchestrator.spec.ts:214` (a 120 s timeout; it reads Nucleus's Activity, which draws the spine,
and passed in the earlier run of the affected specs too). The nexus suite 32 of 32. Real records, main's build and the branch's alternated: on the
largest record first rows 189–223 ms against Activity's 216–217 (budget 240), 1,352 DOM nodes
against 4,016, scroll p95 17.0 ms, the largest fold open in 23 ms. Screenshots of the tab on copies
of five workspaces' records and Nucleus's, both themes at 2560×1440 and 1440×900; the README's
image from the e2e harness.

Not verified: a Codex workspace's thread on real records (the e2e suite's Codex specs pass); a
Hive workspace's Run tab beside it on real records (`hive-pages.spec.ts` passes).

Merged into main (2026-11-16).
