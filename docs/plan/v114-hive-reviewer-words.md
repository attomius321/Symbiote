# V114 — The running reviewer's words, thinking and calls in the Thread and Run tabs

[Index](../PLAN.md) · [Journal](../journal/v114-hive-reviewer-words.md)

**Status:** merged into `main` on 2026-11-19; built (2026-11-19), on branch `feature/hive-reviewer-words` (the workspace's, from
`main` at `bade009`); not merged.

**Problem** (the brief: "show the running reviewer's work the way the writer's is shown, not only
the command it runs now"). Hive's running reviewer (HV3) writes what it says, its thinking and its
tool calls into its review's log as they come (decision 696). A Hive workspace's page shows none
of it but the last call: the Run tab's running review is one line (`liveWords`: the step and
`doing`), an ended one only its verdict, summary and a Full log terminal; the Thread shows the
writer alone. Measured on the 115 review logs on this machine (this repository's, the Hive
spikes', the caches'):

| What | Value |
|---|---|
| A log's size | up to 70 KB, nearly all the install's and reruns' output |
| The reviewer's lines in one log | up to 97 (400 is Live's cut, `REVIEW_LINES`) |
| Tool calls, messages, thinking | 1,732 calls, 228 messages, 25 thinking lines in 19 logs |
| A log's stream once its review ended | open, read again every 250 ms (`streamLog`) |

Two things the design follows from: a log names no call ids (a result comes after its call, in
order), and the log stream never closes a finished log, so a Thread of five rounds read through it
would hold five of the browser's six connections, each read four times a second.

**Goal**: in a Hive workspace, the Thread shows the reviewer's messages, thinking and calls in time
order with the writer's, drawn with the writer's parts; the Run tab shows the same for each round's
review, streaming while it runs and folded under its item once it ended. Without Hive (a
normal-mode workspace, History's Thread, Nucleus's Activity) nothing changes.

## The CLI: an ended log read once

- `GET /api/workspaces/hive/said?branch=&log=` (`server-workspaces.ts`, `said` in
  `hive-workspace.ts`): one JSON answer, the log's lines without the commands' output (`out`),
  the last 400, `cut: true` when lines were dropped. Refused from another site, as the log's
  stream is. A missing log is a 404.
- The running review stays on the stream (`useReviewLines`, unchanged).

## The viewer: the reviewer's lines, read once

- `useReviewerLogs(branch, detail)` (`workspaces/useReviewerLogs.ts`): each ended review's log
  (`detail.reviews[].log`) read once through `/said` and kept in a module cache by branch and log
  (an ended log never changes), shared by the Thread and the Run tab; the live one
  (`detail.live.log`, kind `review`) streamed by `useReviewLines`. A review that ends keeps its
  streamed lines until its read comes. No timer of its own: new logs come with Hive's record's
  reads (`useHiveDetail`, the list's version and the record's touch).

## The reviewer's events (`activity/reviewer.ts`, pure)

`reviewerEvents(review, lines, { live, sender })` turns a review's lines into Activity's events,
keys stable as the log grows (`reviewer:<log>:<n>`):

- The step `review` starts it: a `start` event from the agent's `start` line ("Claude Code 2.1.325
  · claude-opus-5-5"), its session the log id.
- `say`: a message (`report` kind, sender "Running review · round 2"; "run 2, round 1" once a
  second run exists), drawn as Markdown.
- `tool` then `result`: one call, results paired with calls first in, first out; its times from
  the two lines; a failed result (not "N lines") failed; a read's "(from line …)" split off its
  subject.
- The steps `install` and `rerun` (Symbiote's commands, not the reviewer's): calls with
  `source: 'symbiote'`, a rerun a test, its end's `ok` its outcome.
- `think`: a new event kind, `thought`, inside the phase of the call after it (else before it),
  drawn dimmed among its calls when the phase opens; never on a fold's line or in its counts.
- `note` ("Writing its answer"): a `thought`-like dim line, `note`.
- The review's end, once it has one: a `review` milestone that stands on the spine as the person's
  verdict does: "Running review of round 2: 1 defect proven" in the verdict's tone.

`activityEvents` takes them as one more source, in time order with the writer's. The start and
end milestones keep the reviewer's calls in folds of their own. A reviewer's message sits on the
agent's side with the review mark on the rail (`side: 'reviewer'`). A call without a result runs
while its review is the live one (`Context.reviewing`). The live strip, while a review runs and
the writer does not work, is the reviewer's (`reviewerLive`): its open call and phase, else
Thinking since its last result, with "Running review" as its head. The raw stream lists the log's
lines as recorded (`source: 'reviewer'`).

## The Thread and the Run tab

- `ThreadTab` takes `hive` (Workspace's `hive.detail`); without it, today's tab.
- `ActivityTimeline`'s rows become `SpineList`, drawn by it and by the Run tab.
- The Run tab's running review: its line, then the live strip and that review's rows, the newest
  at the end, in a box of capped height that scrolls; Full log beside its time, as the running
  check's.
- An ended review: "What it did", closed (`hive-more`), opening to the same rows, read when first
  opened (or from the Thread's read); Full log as today.

## Verification

1. **Unit** (red first): `reviewerEvents` on the real logs of `test/fixtures/live/records` (counts,
   pairing, keys stable as lines come, a cut log, an unfinished call running only live); groups and
   spine with a reviewer (its own folds, thoughts in phases not counted, its end standing); the
   reviewer's live strip; without Hive the events equal today's; the CLI's `said`.
2. **e2e** (`hive-pages.spec.ts`, routed from the real records): the Thread in order with the
   writer's; the Run tab streaming, Full log; ended reviews for approved, changes, error and two
   rounds; one `/said` read per ended log, opened streams counted.
3. `pnpm check`, `pnpm build`, `pnpm test:e2e`; `viewer-check` screenshots at 1x, both themes,
   every state.

**Risks**

| Risk | Mitigation |
|---|---|
| A result paired with the wrong call when calls run at once | Claude Code returns results in its calls' order; a result without an open call is dropped, never guessed |
| Many rounds open many reads | Ended logs one read each, cached; only the live one streams |
| The reviewer's calls merged into the writer's phases | Its start and end are milestones: groups never cross them |

## Milestones

| # | Milestone | Output |
|---|---|---|
| V114 | The reviewer's words, thinking and calls in the Thread and the Run tab | this plan |

**Decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1203 | How an ended review's log is read | **Once, as JSON, its lines without the commands' output, the last 400 (`/api/workspaces/hive/said`); kept by the page; only the running review streams** | The stream never closes a finished log: five rounds would hold five of six connections |
| 1204 | Where the reviewer's entries come from | **Derived from the review logs in the page, beside the writer's thread; the thread file, its export and MCP's `thread` stay the writer's** | The brief: the thread file is the writer's conversation |
| 1205 | Who sends the reviewer's messages | **"Running review · round N" ("run R, round N" past one run), on the agent's side with the review mark** | It is an agent at work, not one of Symbiote's senders |
| 1206 | Its thinking | **A dimmed line among its phase's calls, in the fold, never counted** | The writer's thread records none; the brief |
| 1207 | Pairing a call and its result | **First in, first out; a result with no call open dropped** | The log keeps no call id; Claude Code answers in order |
| 1208 | The install and the reruns | **Calls of Symbiote's own (`source: 'symbiote'`) in the reviewer's folds** | They are the review's proof, not the reviewer's calls |
| 1209 | The review's end in the Thread | **A row that stands on the spine, in its verdict's tone** | As the person's verdict stands |
| 1210 | The Run tab's review | **Live: the strip and its rows, Full log; ended: "What it did", closed, read when opened** | As the running check; the brief |

**Not in V114**: History's Thread (it reads no Hive record); the activity export; the reviewer's
lines in the writer's thread file; anything the reviewer does.

## As built (V114)

- **The merge is the reviewer module's, not `activityEvents`'**: `withReviewers(events, logs)` in
  `activity/reviewer.ts` merges the reviewer's events into the writer's by time (the writer's
  first at one time), and `withReviewerLines` does the same for the raw stream. `events.ts`
  imports nothing of the reviewer's: pure modules import one way.
- **Its messages are `said` events, drawn as `message` groups**, not `report`s: the newest report
  is the plan that waits (decision 1137) and a report ends the writer's turn for its questions;
  the reviewer's words must not be either.
- **Its thinking is `ToolCall.thought`**, not an event kind: in the 115 logs every thinking line
  comes right before a call (23) or its answer (2), so a line of its own in the phases' code
  (`runsOf`, `sandwiched`, `debugging`) was not needed. Drawn as a "Thinking" row above the call,
  `--muted` and italic (the tokens test keeps `--faint` for marks).
- **"Writing its answer"** (the note that stands for Claude Code's `StructuredOutput` call) is a
  call, paired with its result; another note joins the thinking.
- **The Run tab draws no live strip**: its item's line already says the reviewer's last call and
  its time (`liveWords`); a strip under it said the same twice. Its rows name the sender
  "Reviewer": inside the review's own item its round goes without saying.
- **The review's start and end are left out of the Run tab's rows**: its item says both.

**Results.** Unit: 13 tests of the reviewer's events (`test/activity-reviewer.test.ts`) on HV4's
real logs and made ones; 2 CLI tests of `/said` (the service and the route). e2e: 4 tests
(`e2e/hive-reviewer.spec.ts`) on HV4's three real review logs moved to the proofs' times: the
Thread's senders in order, its thinking, the Run tab live and ended, a review with no answer, each
ended log read once (2 reads for 2 reviews across the Run tab and the Thread). Screenshots of the
Thread (ended, opened to a thought, live) and the Run tab (live, approved, changes, no answer) at
1x, both themes, in `packages/viewer/coverage/v114/` (not committed). History's Thread, the
activity export and MCP's `thread` are unchanged.
