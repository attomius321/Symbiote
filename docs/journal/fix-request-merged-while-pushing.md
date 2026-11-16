# Journal: Fix — a request merged while Hive pushes lands; it does not stop

[Index](../JOURNAL.md) · [Plan](../plan/fix-request-merged-while-pushing.md)

## Fix — a refused push reads the request first (2026-11-14, branch `fix/request-merged-while-pushing`)

Found by [HV12's run again](hv12-issue-loop-real-run.md) (its second entry): request #9 merged
on GitHub at 16:37:14 while Hive's writer merged `main` in too. Hive's push at 16:37:38 was
refused (fetch first), and Hive stopped a landed workspace for 13 s, until its 60 s request poll
came due.

**Learned**:
- **A refused push is news of the forge's branch.** At a landing by request, the only reason the
  forge refuses Hive's branch is that someone else wrote it: the person's resolution, and here
  the person's merge right after. `land` stopped on the push (792) before it read the request,
  and the gate read it only when its poll was due.
- **The order matters in the test, as the plan says.** With the forge's merge before Hive takes
  the writer's turn, Hive's look at `writing` reads the request first (the tests' poll is 0) and
  lands it, and the test passes on `main`. The run's order, the merge after the turn is taken,
  is the one that fails.
- **Past the poll only for an open request.** A request already merged on record, whose start
  branch the person's checkout keeps from fast-forwarding (770), would otherwise push and fetch
  at every round. It now waits its poll at the gate instead of stopping as "not pushed"; no test
  reaches it.

**Fixed**: `watchRequest` (`packages/cli/src/hive-forge.ts`) takes `now`, which skips its
`dueRead` checks. `land` (`packages/cli/src/hive-landing.ts`) reads the request on record through
it when its push fails: `ended` returns (merged landed, closed stopped as `request-closed`);
open, or a read that failed, stops with the push's words as 792 says (decision 1092).

**Verification**: the plan's test failed on `main`'s code on GitHub's and GitLab's fake forges,
`expected [ 'started', 'turn-ended', …(21) ] to not include 'stuck'`, and passes. A second test,
closed on the forge at the same moment, failed on `main`'s code (stopped as a push) and passes;
a third, open with the forge's branch ahead, stops with the push's words on both. HV8's request
tests: 22 of 22 on both forges; Hive's runner tests 97 of 97. `pnpm check` (3896 tests) and
`pnpm build` pass. Not run: a real forge, nor the e2e specs (no viewer change).

Merged into main (2026-11-15).
