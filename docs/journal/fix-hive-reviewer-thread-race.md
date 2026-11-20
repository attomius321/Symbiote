# Journal: Fix — V114's Thread e2e waits for the reviewer's rows

[Index](../JOURNAL.md)

## Fix — V114's Thread e2e waits for the reviewer's rows (2026-11-19, branch `feature/workspaces-refresh`)

Symbiote's merge check of `feature/workspaces-refresh` (V115, V116) failed on one test:
`hive-reviewer.spec.ts:44`, "the Thread: the reviewer's messages…". It read every sender with
`allTextContents()` as soon as the first one showed, and never again. The writer's rows come from
the thread's read; the reviewer's come three reads later (the Hive detail, then each ended
review's log, `useReviewerLogs`). On a slow run they were not drawn yet, and the six "Running
review · round N" senders were missing. Fixed on this branch at the person's ask: the senders are
one `toHaveText([...])`, retried until the whole list matches; the folds' count after them is an
`expect.poll`.

**Learned**:
- **It was `main`'s, not the branch's.** 24 runs at once on 16 workers: 2 failed on the branch's
  build and 2 on `main` at `c7b4b55` (before V115), built from `git archive`, with the same diff (the
  six reviewer senders missing). Alone it passed 3 of 3 each time.
- **One read of a list is a race wherever its rows come from more than one read.** A locator
  assertion retries; `allTextContents()`, `count()` and `textContent()` do not.

**Verification**: 48 runs at once on 16 workers, 48 passed; the whole spec 8 times over, 32 of 32.
`pnpm check` (4,377 tests); `pnpm test:e2e`: 559 viewer and 32 nexus passed.

Merged into main (2026-11-19).
