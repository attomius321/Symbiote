# Journal: Fix — A closed issue is not started again

[Index](../JOURNAL.md) · [Plan](../plan/fix-closed-issue-not-startable.md)

## Fix — the start reads the issue's state, the card says it is closed (2026-11-15, branch `fix/closed-issue-not-startable`)

Asked: HV13b's real run left #14 closed, its workspace landed, and its Hive card still offered
**Start in Hive**. HV12's first run had noted that neither the start nor the card reads an issue's
state.

**Learned**:
- **Closing an issue keeps its take "on the current text".** The snapshot's hash reads no state
  (`issue-snapshot.ts`), so a take stays current after a close, and decision 1011's "classified
  again first" never runs for it. The state needs its own check.
- **The start already reads the issue from the forge.** `viewIssueStarter`'s `now` calls
  `issues.one`, which reads the issue whole each time for its hash. The state comes with that
  read: no second forge call, and never the page's older list.
- **Checked before the hash.** A closed issue that also changed would otherwise be classified
  again first (about $0.03) only to be refused.
- **Every caller goes through one function.** The page's click, `start_from_issue` (Nucleus and
  `symbiote mcp`) and HV13b's queue all call `issueStarter`'s `start`; the fix is there once. The
  queue never meets a closed issue: the label watch lists open ones.
- **A failed read refuses in the forge's words, as before.** It is not read as closed, and a start
  never goes ahead on a guess either.

**Fixed**: `start` (`packages/cli/src/issue-start.ts`) refuses a closed issue with a 409, "Issue
#14 is closed: reopen it to start work on it", right after the forge's read; `now` gives the
state. `startOffer` (`packages/viewer/src/issues/classification.ts`) takes the issue's state and
offers no Start in Hive on a closed issue; the card shows the same words. A reopened issue is
offered and starts, on `<kind>/<n>-<slug>-2` when the landed workspace left its branch. Decision
1116.

**Verification**: tests first, run red on `main`'s code: three of four new `issue-start.test.ts`
tests (the fourth, a failed read, holds the kept behavior), the viewer's `startOffer` test, an MCP
test on the real starter, and an e2e on a real `symbiote view` with the fake forge (closed after
the page read it: refused on the click; read again: the card's words; reopened: started). The
e2e was run against the reverted sources and failed at the refused line. HV10b's start tests and
HV13b's 26 queue tests are unchanged and pass. `pnpm check` (287 files, 4,035 tests),
`pnpm build`, `pnpm test:e2e`. Not run on a real forge: the state comes from the same
`getIssue` read HV10b's real runs already made.

Merged into main (2026-11-15).
