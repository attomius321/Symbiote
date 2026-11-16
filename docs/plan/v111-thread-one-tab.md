# V111 — Thread and Activity as one tab

[Index](../PLAN.md) · [Journal](../journal/v111-thread-one-tab.md)

**Status:** merged into `main` on 2026-11-16 (built 2026-11-16), on branch `feature/thread-activity-one-tab` (the
workspace's, from `main` at `698ff8f`); the person's OK on 2026-11-16 ("Thread. Go as
recommended").

**Problem** (asked: "not everything handles the format, and I end up with \*\*\*TEXT\*\*\*. A
background task ended message is hard to read"; the person agreed to combine Thread and Activity
into one tab). Measured on the 208 threads and 154 activity records in `symbiote/` (2026-11-16):

| What | Count | Today |
|---|---|---|
| Symbiote's prompts (briefs) with Markdown | 204 of 208 | plain text |
| Later prompts with Markdown (the person's, Hive's, Nucleus's, the merger's) | 132 of 466 | plain text; 47 noted as sent by Symbiote (Nucleus 25, Hive 11, the merger 11) |
| The agent's questions with Markdown | 10 of 90 | plain text |
| Reports with Markdown | 641 of 764 | Markdown, the only ones (`ThreadTab.tsx`, `GroupRow.tsx`'s `MilestoneDetail`) |
| Background task ends (`<task-notification>`) | 872 | one line of Claude Code's `<summary>` |
| … with HTML entities in it | 162 (19 %) | `&gt;`, `&amp;` shown as typed |
| … longer than 120 characters | 173 | median 86, p90 306, longest 7,719 (a commit message in a heredoc) |
| … naming their call (`tool-use-id`) | 745 | 580 of those calls recorded, 275 with the agent's own description |

The summaries come in five shapes: `Background command "…" completed (exit code N)` (646),
`… failed with exit code N` (51), `Monitor event: "…"` with an `<event>` (127),
`Monitor "…" stream ended` (45), `Agent "…" finished` (5); Nucleus's record adds
`MCP task <id> (<server>/<tool>) completed.` with a `<result>`.

What causes it:

- Thread (`ThreadTab.tsx`, `thread-items.ts`) draws only the agent's reports through
  `ui/markdown.ts`; every other message as written. A task's end is `A background task ended: `
  and the raw summary (`thread-items.ts:101-108`).
- Activity (`ActivityTab.tsx`, `activity/`) holds every Thread item as a milestone between the
  phases of the agent's work, folded to a one-line title, opening to the same plain text; a task's
  end a row of its own between phases, the same raw summary cut to a line. The person reads the
  conversation twice, drawn two ways.

On the largest record (`feature/redesign-finish`, 2,140 lines; the tab reads the newest 1 MB,
1,072 calls), Chromium headless at 1440×900, median of 5 loads, from navigation to the list's
first row: Activity 217 ms (159 rows, 4,016 DOM nodes), Thread 168 ms (27 rows, 891 nodes); both
scroll at 60 fps (frame median 16.7 ms, p95 ≤ 17.0). Nucleus's Activity (131 messages): 145 ms,
281 rows, 5,210 nodes, 69 ms of long tasks.

**Goal**: one tab, **Thread**: the conversation is its spine, every message open and drawn as
Markdown whoever wrote it; the work between two messages folded to one line that opens to its
phases and calls as Activity draws them; a task's end a small row in its phase, in words. Kept:
the reply box, Approve plan, the verdict to send, the raw stream, the export, the live strip,
Nucleus's page on the same timeline. Today's addresses open it.

The screens (a prototype in a copy of the viewer, on copies of real records, both themes at
2560×1440 and 1440×900): [the plan's page](https://claude.ai/artifact/VfYGB4P4MqPGgnfX9YMieR).

## The tab

- **Its name: Thread** (decision 1131). The conversation is its spine and the reply box is under
  it. The workspace's tabs: Run (a Hive workspace's), the agent's terminal, **Thread**, **Brief**,
  then its shells. "Activity" stays the name of the export (`symbiote activity`, Export) and of
  Nucleus's tab.
- **Addresses** (decision 1132): `&thread` opens it, and so does `&activity` (V48's tab), as
  `&review` opens Run (decision 860); a tab picked later writes `&thread`. No tab named: the
  terminal where one runs, else Thread, as today. History (V77): its tabs Thread, Brief, Changes;
  `&activity`, `&thread` and no tab open Thread (amends 562's "Activity (first), Thread").
  Nucleus's page keeps `?activity` and its tab's name.

## The spine (`activity/spine.ts`, `activity/SpineRows.tsx`)

Rows on Activity's rail (time · tile · body), from Activity's groups (`activityGroups`):

- **Messages, open, as Markdown** (decision 1133): the agent's reports (headed by its name, or
  Nucleus's), the person's messages ("You"), Hive's, Nucleus's (its name, Alpha Ceph in Hive
  mode), the merger's ("Symbiote"), the verdict sent ("Your verdict"), the review's verdict, the
  agent's questions (each question as Markdown, its options as chips; violet while it waits) and
  permissions. All through `ui/markdown.ts`: no HTML string, links only to the web or mail, images
  never loaded. Pasted text loses its `<pasted_content>` tags. The agent's words on the ground,
  full width, as Thread draws them; the person's and Symbiote's senders' in the lighter bubble, as
  wide as their words (V74's).
- **The brief folded**: "Symbiote's prompt" and the prompt's first heading on one line, opening
  to the whole prompt as Markdown.
- **The plan** (decision 1137): the newest report while a plan waits (`plan-ready`, decision
  833), typeset as today (no bubble, larger headings), tagged "Plan · waits for your OK"; the tab
  opens at its head rather than at the end.
- **Standing on the spine**, not folded: a Confirm (Nucleus's), an error, a failed end.
- **The work between two messages, folded** (decision 1134): every other group (phases, commits,
  a session's start and end, the workspace made, a compaction) between two of the rows above is one
  fold. Its line: its kinds of work as dots in their V74 colours, then what it did, in a fixed
  order, counting only what was recorded: explored (N files when every look was a `Read`, else
  N×), edited (N files when the edits name them, else N×), ran tests N× (and how many failed, in
  red), looked at N screenshots, used the web N×, used Symbiote's tools N×, N commits, N background
  tasks failed. Its start and length in the time column; "N phases" and a chevron at the right.
  Opened, its groups are drawn on the rail as Activity draws them (`GroupRow`, unchanged), each
  opening to its calls; "Hide" closes it. Closed by default, the newest too: the live strip says
  what runs. A stretch with no call or commit shows its marks as quiet one-line rows, as today.
  Most of the agents' work runs through Bash (312 of 349 calls on `refactor/cli-services`): files
  are named only where the record names them (precise beats complete).

## A background task's end (`activity/task-end.ts`)

Decision 1135. `taskEnd(text)` reads a `<task-notification>`: its call (`tool-use-id`), status,
exit code, what it was (a command, a monitor's event or end, a subagent, an MCP task), what
Claude Code quoted and the whole summary, an event's text, its output file; every value with its
HTML entities decoded (named and numeric).

- It joins the phase at its time: the phase it starts (the work after it in the same stretch),
  else the one before; never a fold's boundary. With no work beside it, it is its own small row on
  the spine.
- Its row, among the phase's calls: ✓ (completed, exit 0), ✗ (failed or a non-zero exit, with
  "exit N"), stopped (killed); its words: the call's own description (Activity's `about`), else
  Claude Code's quote when it reads as words, else "Background command" and the command's first
  line as code; "background task ended"; how long, from its call's start; its time.
- Opened: the whole command, decoded, with Copy; a monitor's event; status, exit code, output
  file, started, ended, took.
- A phase holding one says so in its summary ("a background task ended", red when it failed); a
  fold counts the failed ones.

## Nucleus's Activity

Decision 1136. It shares the timeline (NU2): it draws the same spine, its messages open as
Markdown, its calls folded between, its Confirms standing. Its tab, address and record are
unchanged; its conversation page is out of scope.

## Code

- `activity/task-end.ts` (new, pure): `decodeEntities`, `taskEnd`, `taskOutcome`, `taskWords`.
- `activity/spine.ts` (new, pure): `spineRows`, `foldParts`, `foldKinds`.
- `activity/SpineRows.tsx` (new): `MessageRow`, `FoldRow`, a lone task's row.
- `activity/milestones.ts`: a message's group carries its sender, its side and its whole text;
  one vocabulary for senders (replaces `thread-items.ts`'s `SENT_LABELS` and `senderOf`'s split).
- `activity/groups.ts`: task ends and subagents' hand-backs join their phase.
- `activity/GroupRow.tsx`: a task end among a phase's events; the phase's summary says so.
- `activity/ActivityTimeline.tsx`: draws the spine; the bar counts messages, phases and calls;
  rows memoised by what they show, each text lexed once.
- `ActivityTab.tsx` becomes `ThreadTab.tsx` (the old list and `threadItems` go; `useThread`,
  `askedFor`, `promptFrom`, `replyMode`, `verdictToSend` stay); `Workspace.tsx`,
  `WorkspaceTabs.tsx` (`View` without `activity`), `tab-address.ts`, `history.ts`,
  `WorkspaceHistory.tsx`.
- Styles in `workspaces/ActivityTab.css` beside the rail they extend: tokens and the `--size-*`
  scale only; `--you` only on a waiting question.

## Verification

1. **Tests first** (red before): every sender's message is a message row with its whole text and
   renders as Markdown (`renderToStaticMarkup`: `**b**` a `<strong>`, `##` a heading, a list a
   `<ul>`), and the unsafe cases stay safe for every sender (`<script>` as text, a `javascript:`
   link not a link, an image not loaded); the five task-end shapes and Nucleus's MCP task read,
   entities decoded, the right words and mark; a task end lands in the phase at its time, never
   splits a fold, stands alone with no work beside it; folding: one fold per stretch, none between
   two messages, its words in order, marks alone as marks, a Confirm standing; `&activity` and
   `&thread` both Thread, History's views.
2. **Nothing else changes**: Activity's groups (`activity-groups.test.ts`), the export's format,
   the raw stream, Nucleus's groups; e2e: `activity.spec.ts` and the Thread tests in
   `workspaces.spec.ts` move to the tab, `nucleus-activity.spec.ts` passes, an `&activity`
   address and a task end with entities in e2e.
3. **Real records**: the scratch repo with copies of `refactor/cli-services`, `fix/ci-green`,
   `feature/redesign-reviews` (cut at its plan), `feature/redesign-finish` and Nucleus's record;
   viewer-check and symbiote-style: both themes at 2560×1440 and 1440×900; History, a Hive
   workspace's tabs, an agent waiting on a question, a Codex workspace.
4. **Cost**: first rows on `feature/redesign-finish` within 10 % of today's Activity tab
   (≤ 240 ms against 217), scroll at 60 fps (p95 ≤ 17.5 ms), the largest fold open in under
   50 ms; Nucleus's long tasks no worse than the prototype's 169 ms.

**Risks**

| Risk | Mitigation |
|---|---|
| Every message lexed and drawn: Nucleus's 131 messages cost 169 ms of long tasks in the prototype against 69 today | Rows memoised by key, text and status (reads every 5 s give new objects); each text lexed once (a cache by text) |
| A task end placed in a phase the person does not expect | The phase's summary and the fold's line say when one failed; the row says "background task ended" and its time |
| Links to `&activity` in notes and History | Both addresses open Thread (1132) |
| The e2e suite's Activity specs and Thread tests | Moved with the tab, in the same commit as the code |

**Order**: the pure parts and their tests (a), the tab (b), verification and docs (c).

## Milestones

| # | Milestone | Output |
|---|---|---|
| V111a | Task ends read; the spine and its fold words; messages with their senders | `task-end.ts`, `spine.ts`, milestones and groups, their tests |
| V111b | One Thread tab: the spine drawn, Activity's tab gone, addresses, History, Nucleus | components, CSS, e2e |
| V111c | Real records, style, cost; docs | viewer-check, symbiote-style, README and the pages guide |

**Decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1131 | Thread and Activity | **One tab, Thread: the conversation open on Activity's rail, the work between two messages folded to a line** (supersedes 372's Activity tab; replaces 531's bubbles with messages drawn whole) | The person read the same conversation twice, drawn two ways |
| 1132 | Today's addresses | **`&activity` opens Thread, as `&thread` does; History's tabs Thread, Brief, Changes, its `&activity` Thread too** (amends 562); **Nucleus's `?activity` and tab unchanged** | Links already written keep working |
| 1133 | Whose words are Markdown | **Every message's, whoever sent it, through `ui/markdown.ts` and its rules** (extends 118 from the agent's reports) | 204 of 208 briefs and 132 of 466 later messages carry Markdown |
| 1134 | The fold's line | **Its kinds as dots, then what it did in a fixed order, counting only what was recorded ("files" only where named); its start and length in the time column; closed by default** | Most work runs through Bash: files are not known; precise beats complete |
| 1135 | A background task's end | **A small row in the phase at its time: its mark, the call's own description, how long; the whole command, decoded, only opened; its phase and fold say when one failed** | 19 % carry entities; p90 306 characters |
| 1136 | Nucleus's Activity | **The same spine; its name, address and record unchanged** | It shares the timeline (NU2); its page is out of scope |
| 1137 | A plan that waits | **Typeset as today and tagged; the tab opens at its head** (keeps 833) | The plan is read from its top |

**Not in V111**: the terminal view; Hive's Run tab; the export's format; Nucleus's conversation
page; a reading width for messages on wide screens (offered, the person kept them full width).

## As built (V111)

- **The review's verdict stands on its own line** (1131, 1133): the plan drew it as a message.
  With the verdict sent ("Your verdict", the person's message in Symbiote's words), its words
  were drawn twice (an e2e test caught it). The review's verdict is now a line, "Review: Changes
  requested", opening to its words as Markdown; the verdict sent is the message.
- **The view follows the end again once a plan is answered** (1137): opening at the plan's head
  stopped the tab following the end, and the reply sent under it was out of sight (e2e). When no
  plan waits any more, the view goes back to the end and follows it.
- **Opening a fold follows too**: the view follows the end when a message or a phase is added,
  not only a message.
- **A phase holding a task's end says so** in its summary ("a background task ended", red with
  "failed"), so it is found without opening each phase; a lone task's end (Nucleus's MCP tasks
  between two answers) is its row on the spine, as the spike found.
- **Shared parts moved**: `Fact`, `CopyButton` and `timeOf` from `GroupRow.tsx` to
  `activity/EventFacts.tsx`, for `activity/TaskRow.tsx`; `markdownLine` in `ui/markdown.ts` draws
  the folded brief's heading; `useHive` gives a server snapshot (off), so a row with Nucleus's
  icon renders in a test.
- **The rows' component is `SpineRows.tsx`**, not `Spine.tsx`: beside `spine.ts` that name differs
  only by case, which macOS's file system cannot hold (`test/files.test.ts`). The merger's check
  on `main` caught it; the branch's own check passed because the file was not yet tracked by git,
  whose list the guard reads.
- **`threadItems` is gone** with the old list (its tests with it); `promptFrom`, `askedFor`,
  `replyMode` and `verdictToSend` stay in `thread-items.ts`.
- **e2e**: `activity.spec.ts` is `thread.spec.ts`, reached by `&activity`; the other specs' Thread
  selectors (`.thread-you`, `.thread-agent`, `.thread-plan`) moved to the spine's; "your messages
  stay as written" became "your message is drawn as Markdown".
- **README**: `docs/images/activity.png` is `docs/images/thread.png`, the Thread tab with a fold
  open and a task's end in its phase, from the e2e harness (`packages/viewer/coverage/`, not kept);
  not quantized (182 KB against the old 64 KB).

**Results.**

- Tests first: `task-end.test.ts` (9) and `thread-spine.test.ts` (13) red on stubs, then green.
  `pnpm check`: 293 files, 4,099 tests. e2e: the viewer suite 511 of 513 under load, the two
  others (`issues-start.spec.ts:216`, `orchestrator.spec.ts:214`) passed alone; nexus 32 of 32.
- The largest record (`feature/redesign-finish`, 1,072 calls read), main's build and the branch's
  alternated, 3 rounds of 5 loads, under other workspaces' load (load average 7–11); the two quiet
  rounds' medians, from navigation to the list's first row:

  | Tab | First rows | Rows | DOM nodes | Scroll p95 |
  |---|---|---|---|---|
  | main's Activity | 216, 217 ms | 159 | 4,016 | 16.9 ms |
  | main's Thread | 170, 185 ms | 27 | 891 | 16.9 ms |
  | The one tab | 223, 189 ms | 29 | 1,352 | 17.0 ms |

  Within the budget (≤ 240 ms). Its largest fold (36 phases) opens in 17–28 ms (median 23).
- Nucleus's Activity (131 messages): first rows 172 / 153 ms on main, 226 / 163 ms on the branch
  in the quiet rounds; long tasks 59 ms on main, 162 ms on the branch (every message lexed and
  drawn), under the prototype's 169 ms; scroll at 60 fps.
- Screenshots on copies of real records (`refactor/cli-services`, `fix/ci-green`,
  `feature/redesign-reviews` at its plan, Nucleus's record, `chore/remove-cpr` in History), both
  themes at 2560×1440 and 1440×900.
