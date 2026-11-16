# Fix — A closed issue is not started again

[Index](../PLAN.md) · Found by [HV12's real run](../journal/hv12-issue-loop-real-run.md) and
[HV13b's](../journal/hv13-issue-intake.md)

**Status:** merged into `main` on 2026-11-15 (built 2026-11-15).

**Kind** fix · **Branch** `fix/closed-issue-not-startable` · **Size** S · **Depends on** HV10b, HV13b

## The brief

**What happens**: the Issues page's Hive card offers **Start in Hive** on an issue that is closed
and whose workspace landed: #14 on the scratch repository after HV13b's real run. `startOffer`
(`packages/viewer/src/issues/classification.ts`) reads the workspace's step and the record's
decision, never the issue's state. The server does not read it either: `startFromIssue`'s `start`
(`packages/cli/src/issue-start.ts`) starts a writer on finished work, from a click or from
Nucleus's `start_from_issue`. Since HV13b, issues land and close by themselves, so closed, landed
issues are common. The queue never starts one again: it left the queue as `started`, and the watch
reads open issues only.

**How to reproduce**: a take on the issue's current snapshot, its workspace landed, the issue
closed on the forge. The card offers Start in Hive, and `POST /api/issues/<n>/start` starts a
workspace. Closing an issue does not change its snapshot's hash (`issue-snapshot.ts` reads no
state), so the take stays "on the current text".

**Done when**: the card offers no Start in Hive on a closed issue and says why; the server and
`start_from_issue` refuse a closed issue with words; a reopened issue starts as before (HV12's runs
reopened and started issues 1 and 2 again). HV10's and HV13b's start and queue tests unchanged.

## Design

- **The server reads the state where it already reads the issue.** `start` asks the context's
  `now(number)` for the issue's current hash. In `symbiote view` that is `issues.one`, which reads
  the issue whole from the forge on every call. That read carries `state` too, so `now` returns
  it, and `start` refuses a closed issue right after the read: before the record's hash is
  compared, so a closed issue that changed is not classified again on the way to a refusal (a
  classification costs about $0.03). The refusal is a 409 like the start's others: `Issue #14 is
  closed: reopen it to start work on it`.
- **One place for every caller.** The page's `POST /api/issues/<n>/start`, Nucleus's and
  `symbiote mcp`'s `start_from_issue`, and HV13b's queue all call the one `start`. The queue
  meets no closed issue (the watch lists open ones), so its behavior is unchanged.
- **A failed read refuses as before, in the forge's words.** When the forge cannot be read, `now`
  already returns why, and the start is refused with those words (HV10b, decision 1057). The
  state is not guessed: the refusal never says "closed" for an issue it could not read, and a
  start never goes ahead on the old list's state.
- **The card reads the issue's state from the page's read of the issue.** `startOffer` takes the
  issue's `state`; a take that would be offered on a closed issue gets the same words instead of
  the button. A stale page (closed after it was read) still offers the button, and the server's
  refusal shows on the card. A workspace still open shows as before, closed or not.
- `now`'s `state` is optional in `IssueStartContext`: a context that does not give it is not read
  as closed. `symbiote view`'s context always gives it.

## The failing tests

- `packages/cli/test/issue-start.test.ts`: a closed issue refused for each caller (`page`,
  `nucleus`, `mcp`, `hive`), not classified again, no `started` event; refused though its
  workspace landed, started again once reopened (`-2` branch); the forge's words when it cannot be
  read; `viewIssueStarter` reading the state through `issues.one`.
- `packages/cli/test/mcp.test.ts`: `start_from_issue` on the real starter answers the closed
  refusal in its words.
- `packages/viewer/test/issue-classification.test.ts`: `startOffer` on a closed issue, with and
  without a landed workspace; a reopened one offered; no words for a decision that would offer
  nothing; an open workspace still shown.
- `packages/viewer/e2e/issues-start.spec.ts`: on a real `symbiote view` and the fake forge, a take
  closed after the page read it: the click refused with the server's words, nothing started; read
  again, the card's words and no button; reopened, Start in Hive starts the workspace.

## Decisions

1116 was free on `main` and every branch on 2026-11-15 (1115 the latest on `main`).

| # | Question | Decision | Why |
|---|---|---|---|
| 1116 | Is a closed issue started from? (extends 1011 and 1014) | **No: the start reads the issue's state from the forge with the hash it already reads, and refuses a closed issue with words, before classifying it again; the card offers no Start in Hive on a closed issue and says the same. A reopened issue starts, whatever an earlier workspace did. A forge read that fails refuses in the forge's words, as before; the state is never guessed** | A closed issue is finished or not wanted; since HV13b issues land and close by themselves, and a click or Nucleus started a writer on #14's landed work. HV12's runs reopened and started issues again, so the state decides, not a past landing |

## As built

As designed. The card's words end with a full stop, as its other notes do; the server's refusal
has none, as its other refusals.

## Results

The new tests failed before the fix, but one: three of the four in `issue-start.test.ts` (two
with "not refused", the view's starter going on to its git read), the viewer's `startOffer` test
(`expected { start: true }`), the MCP test (the start classified the issue again), and the e2e
(the click started; the refused line was not found). The fourth, the forge's words on a failed
read, passed on `main` too: it holds the behavior kept. They pass now. `issue-start.test.ts` has 18 tests, `issue-classification.test.ts` 12, and
`issue-queue.test.ts`'s 26 pass unchanged. `pnpm check` (4,035 tests), `pnpm build` and
`pnpm test:e2e` pass.
