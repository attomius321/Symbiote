# Journal: V114 — The running reviewer's words, thinking and calls in the Thread and Run tabs

[Index](../JOURNAL.md) · [Plan](../plan/v114-hive-reviewer-words.md)

## V114 spike — what the review logs hold (2026-11-19, branch `feature/hive-reviewer-words`)

Read the 115 review logs on this machine: this repository's `symbiote/hive/`, the Hive spikes'
scratch repositories and the caches' Hive records.

**Learned**:
- **The logs are small where it matters**: up to 70 KB a file, nearly all of it the install's and
  reruns' output; the reviewer's own lines are at most 97 in one log, under Live's 400.
- **Thinking is rare**: 25 thinking lines in 19 of 115 logs, beside 1,732 calls and 228 messages.
  Claude Code often leaves it out.
- **No call ids**: a `result` line follows its `tool` line; calls run at once answer in order.
- **The log stream never ends**: `streamLog` reads a finished log again every 250 ms while the page
  holds it. Reading every round's log through it would hold one connection a round.

## V114 — the reviewer's words, thinking and calls in the Thread and the Run tab (2026-11-19, branch `feature/hive-reviewer-words`)

The Thread of a Hive workspace shows its running reviewer's messages, its calls folded between
them and its thinking above the call it led to, in time order with the writer's; its start and
its end (in its verdict's words) stand on the spine. The Run tab shows the same under each round's
review: streaming under the running one, with Full log; under an ended one as "What it did". An
ended log is read once, as JSON, and kept by the page; decisions 1203–1210.

**Learned**:
- **The real log ran longer than the made-up thread around it**: the first e2e put round 1's
  review (504 s) over the writer's next message, and the Thread drew them interleaved, as it
  should. The proofs' times had to make room for real lengths.
- **A reviewer's words cannot be a `report`**: the spine takes the newest report as the plan that
  waits, and a report ends the writer's turn for its questions.
- **Inside the review's item, "Running review · round 2" over each message said its item's name
  three times**: seen only on the screenshots; the Run tab's rows say "Reviewer".

**Verification**: tests first (the CLI's `said` red on "not a function", the viewer's on the
missing module), 13 unit tests of the reviewer's events, 2 of `/said`; e2e 4 tests on HV4's real
logs, with `hive-pages.spec.ts` and `thread.spec.ts` (22 together); `pnpm check`, `pnpm build`,
`pnpm test:e2e` (see the commit). Screenshots of every state at 1x, both themes.

Not verified: a real Hive run with a reviewer streaming into the Thread; the e2e streams a log
cut at one moment, answered once.

Merged into main (2026-11-19).
